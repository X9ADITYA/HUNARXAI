import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { createTurnCheck, loadFaceReader } from './face';
import SAY from './checks.json';
import { preload, recordSentence, speak, stopSpeaking } from './voice';
import { heardPhrase } from './steps';

const PHRASE = { en: 'My voice is clear and I am ready', hi: 'मेरी आवाज़ साफ़ है और मैं तैयार हूँ' };

export default function DeviceCheck({ lang, hear, stream, faceReader, onFaceReader, onDone }) {
  const video = useRef(null);
  const [passed, setPassed] = useState({ face: false, left: false, right: false, voice: false });
  const [level, setLevel] = useState(0);
  const turnCheck = useRef(null);
  const [seen, setSeen] = useState({ faces: 1, turned: 0 });
  const [hearing, setHearing] = useState('');
  const [heard, setHeard] = useState('');
  const [faceState, setFaceState] = useState('loading'); // loading | ready | failed

  const current = ['face', 'left', 'right', 'voice'].find((key) => !passed[key]);
  const pass = (key) => setPassed((old) => (old[key] ? old : { ...old, [key]: true }));

  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);

  useEffect(() => {
    let active = true;
    loadFaceReader()
      .then((reader) => {
        if (!active) return;
        onFaceReader(reader);
        setFaceState('ready');
      })
      .catch((error) => {
        console.error('Face check could not load:', error);
        if (active) setFaceState('failed');
      });
    return () => { active = false; };
  }, [onFaceReader]);

  useEffect(() => {
    Object.values(SAY).forEach((text) => preload(text[lang], lang));
    if (current && current !== 'voice') speak(SAY[current][lang], lang);
    return stopSpeaking;
  }, [current, lang]);

  const watching = ['face', 'left', 'right'].includes(current);
  useEffect(() => {
    if (!faceReader || !watching) return undefined;
    turnCheck.current ??= createTurnCheck();
    const timer = setInterval(() => {
      if (!video.current?.videoWidth) return;
      const look = faceReader(video.current);
      const { passed: done, turned } = turnCheck.current(look.turn);
      setSeen({ faces: look.faces, turned });
      if (done) pass(done);
    }, 100);
    return () => clearInterval(timer);
  }, [faceReader, watching]);

  useEffect(() => {
    if (!stream.getAudioTracks().length) return undefined;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v - 128)), 0) / 128;
      setLevel(peak);
    }, 150);
    return () => {
      clearInterval(timer);
      context.close();
    };
  }, [stream]);

  // Listen to one sentence at a time and let the server write down what was said.
  useEffect(() => {
    if (current !== 'voice' || !stream.getAudioTracks().length) return undefined;
    const stop = new AbortController();
    (async () => {
      await speak(SAY.voice[lang], lang);
      let all = ''; // a pause must not lose the words already heard
      for (let tries = 1; !stop.signal.aborted; tries++) {
        setHearing('listening');
        const wav = await recordSentence(stream, stop.signal);
        if (stop.signal.aborted) return;
        if (!wav) continue;
        setHearing('checking');
        const text = await hear(wav).catch((error) => {
          console.error('Could not check the sentence:', error.message);
          return null;
        });
        if (stop.signal.aborted) return;
        setHeard(text ?? '');
        all = `${all} ${text ?? ''}`;
        // A clear voice is enough if the check is down, or an accent is not understood.
        if (text === null || heardPhrase(all, PHRASE[lang]) || tries >= 3) return pass('voice');
      }
    })().catch((error) => {
      console.error('Microphone check failed:', error);
      setHearing('failed');
    });
    return () => stop.abort();
  }, [current, lang, stream]);

  const items = [
    ['face', lang === 'hi' ? 'चेहरा दिख रहा है' : 'Your face is visible'],
    ['left', lang === 'hi' ? 'सिर बाईं ओर' : 'Head turned left'],
    ['right', lang === 'hi' ? 'सिर दाईं ओर' : 'Head turned right'],
    ['voice', lang === 'hi' ? 'आवाज़ सुनाई दी' : 'Voice heard'],
  ];
  const all = items.every(([key]) => passed[key]);

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div>
        <video ref={video} autoPlay muted playsInline className="max-h-64 w-full -scale-x-100 rounded-2xl bg-black md:max-h-none" />
        {watching && faceState === 'ready' && (
          <div className="mt-3 space-y-1">
            <div className="relative h-3 rounded-full bg-[#DDE5FA]" aria-hidden="true">
              <div
                className="absolute top-0 h-3 w-6 -translate-x-1/2 rounded-full bg-[#2554E8] transition-[left] duration-100"
                style={{ left: `${Math.min(95, Math.max(5, 50 - seen.turned * 2.2))}%` }}
              />
            </div>
            {seen.faces === 0 && (
              <p role="status" className="text-sm font-bold text-[#D94618]">
                {lang === 'hi' ? 'चेहरा नहीं दिख रहा। रोशनी की ओर मुड़िए और कैमरे के पास आइए।' : 'I cannot see your face. Face the light and come closer.'}
              </p>
            )}
          </div>
        )}
        <div className="mt-3 h-2 overflow-hidden rounded bg-[#DDE5FA]" aria-label="Microphone level">
          <div className="h-full bg-[#0EA874]" style={{ width: `${Math.min(100, level * 250)}%` }} />
        </div>
      </div>
      <div className="space-y-3">
        <h2 className="font-display text-xl font-extrabold">{current ? SAY[current][lang] : lang === 'hi' ? 'सब ठीक है' : 'All checks passed'}</h2>
        {current === 'voice' && <p className="rounded-xl bg-[#EBF1FF] p-3 text-lg font-bold text-[#1B2559]">“{PHRASE[lang]}”</p>}
        {current === 'voice' && (
          <p role="status" className="text-sm">
            {hearing === 'listening' && (heard
              ? (lang === 'hi' ? `सुना: “${heard}”। कृपया फिर से पढ़िए।` : `I heard “${heard}”. Please read it once more.`)
              : (lang === 'hi' ? 'सुन रहा हूँ…' : 'Listening…'))}
            {hearing === 'checking' && (lang === 'hi' ? 'जाँच रहा हूँ…' : 'Checking…')}
            {hearing === 'failed' && (lang === 'hi' ? 'माइक्रोफ़ोन नहीं चला।' : 'The microphone did not work.')}
          </p>
        )}
        <ul className="space-y-1">
          {items.map(([key, label]) => (
            <li key={key} className="flex items-center gap-2 text-sm font-semibold">
              {passed[key] ? <CheckCircle2 className="h-4 w-4 text-[#0EA874]" /> : <Circle className="h-4 w-4 opacity-40" />}
              {label}
            </li>
          ))}
        </ul>
        {faceState === 'loading' && <p className="text-sm">Loading the face check…</p>}
        {faceState === 'failed' && <p className="text-sm text-[#D94618]">The face check could not load on this network.</p>}
        <button type="button" disabled={!all} onClick={() => onDone([])} className="min-h-11 rounded-xl bg-[#2554E8] px-5 font-bold text-white disabled:opacity-40">
          {lang === 'hi' ? 'टेस्ट शुरू करें' : 'Start the test'}
        </button>
        {!all && (
          <button type="button" onClick={() => onDone(items.filter(([key]) => !passed[key]).map(([key]) => key))} className="block text-sm underline">
            Continue without the remaining checks (this is noted for the reviewer)
          </button>
        )}
      </div>
    </div>
  );
}
