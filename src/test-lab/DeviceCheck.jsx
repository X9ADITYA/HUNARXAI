import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { loadFaceReader } from './face';
import { canListen, listen, speak, stopSpeaking } from './voice';
import { heardPhrase } from './steps';

const PHRASE = { en: 'My voice is clear and I am ready', hi: 'मेरी आवाज़ साफ़ है और मैं तैयार हूँ' };
const SAY = {
  face: { en: 'Look straight at the camera.', hi: 'सीधे कैमरे की ओर देखिए।' },
  left: { en: 'Slowly turn your head to your left.', hi: 'धीरे से अपना सिर बाईं ओर घुमाइए।' },
  right: { en: 'Now turn your head to your right.', hi: 'अब अपना सिर दाईं ओर घुमाइए।' },
  voice: { en: 'Now read the sentence on the screen aloud.', hi: 'अब स्क्रीन पर लिखा वाक्य ज़ोर से पढ़िए।' },
};

export default function DeviceCheck({ lang, stream, faceReader, onFaceReader, onDone }) {
  const video = useRef(null);
  const [passed, setPassed] = useState({ face: false, left: false, right: false, voice: false });
  const [level, setLevel] = useState(0);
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
    if (current) speak(SAY[current][lang], lang);
    return stopSpeaking;
  }, [current, lang]);

  useEffect(() => {
    if (!faceReader || !['face', 'left', 'right'].includes(current)) return undefined;
    const timer = setInterval(() => {
      if (!video.current?.videoWidth) return;
      const look = faceReader(video.current);
      if (look.faces !== 1) return;
      if (current === 'face' && look.turn === 'centre') pass('face');
      else if (look.turn === current) pass(current);
    }, 300);
    return () => clearInterval(timer);
  }, [faceReader, current]);

  useEffect(() => {
    if (!stream.getAudioTracks().length) return undefined;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    let loud = 0;
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v - 128)), 0) / 128;
      setLevel(peak);
      // Without speech recognition, a second of clear sound is the microphone check.
      if (!canListen() && peak > 0.1 && ++loud >= 6) pass('voice');
    }, 150);
    return () => {
      clearInterval(timer);
      context.close();
    };
  }, [stream]);

  useEffect(() => {
    if (current !== 'voice') return undefined;
    return listen(lang, (text) => {
      setHeard(text);
      if (heardPhrase(text, PHRASE[lang])) pass('voice');
    });
  }, [current, lang]);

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
        <video ref={video} autoPlay muted playsInline className="w-full -scale-x-100 rounded-2xl bg-black" />
        <div className="mt-3 h-2 overflow-hidden rounded bg-[#DDE5FA]" aria-label="Microphone level">
          <div className="h-full bg-[#0EA874]" style={{ width: `${Math.min(100, level * 250)}%` }} />
        </div>
      </div>
      <div className="space-y-3">
        <h2 className="font-display text-xl font-extrabold">{current ? SAY[current][lang] : lang === 'hi' ? 'सब ठीक है' : 'All checks passed'}</h2>
        {current === 'voice' && <p className="rounded-xl bg-[#EBF1FF] p-3 text-lg font-bold text-[#1B2559]">“{PHRASE[lang]}”</p>}
        {current === 'voice' && heard && <p className="text-sm opacity-70">{heard}</p>}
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
