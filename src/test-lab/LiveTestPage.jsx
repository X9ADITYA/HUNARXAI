import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import DeviceCheck from './DeviceCheck';
import Walkthrough from './Walkthrough';
import { createLog, startRecording } from './recorder';
import { buildSteps } from './steps';

const storedLang = () => {
  try { return JSON.parse(localStorage.getItem('benchwork_v2_lang')) === 'hi' ? 'hi' : 'en'; } catch { return 'en'; }
};

export default function LiveTestPage() {
  const [stage, setStage] = useState('intro'); // intro | check | test | done
  const [lang, setLang] = useState(storedLang);
  const [stream, setStream] = useState(null);
  const [error, setError] = useState('');
  const [faceReader, setFaceReader] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [steps] = useState(() => buildSteps());
  const log = useRef(null);
  const recording = useRef(null);
  const selfView = useRef(null);
  const keepReader = useCallback((reader) => setFaceReader(() => reader), []);
  const hasMouse = window.matchMedia('(pointer: fine)').matches;

  useEffect(() => () => stream?.getTracks().forEach((track) => track.stop()), [stream]);
  useEffect(() => () => outcome?.videoUrl && URL.revokeObjectURL(outcome.videoUrl), [outcome]);
  useEffect(() => {
    if (selfView.current) selfView.current.srcObject = stream;
  }, [stream, stage]);

  const allow = async () => {
    setError('');
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, frameRate: 15 },
        audio: true,
      });
      setStream(media);
      setStage('check');
    } catch {
      setError('The camera or microphone is blocked. Allow them in the browser, or continue without them.');
    }
  };

  const begin = (skipped) => {
    log.current = createLog();
    if (skipped.length) log.current.add('check_skipped', { checks: skipped });
    recording.current = stream ? startRecording(stream) : null;
    log.current.add(recording.current ? 'camera_on' : 'camera_off');
    setStage('test');
  };

  // While the test runs: note tab switches, a missing face and extra faces.
  useEffect(() => {
    if (stage !== 'test') return undefined;
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.hidden) hiddenAt = performance.now();
      else if (hiddenAt) log.current.add('tab_hidden', { seconds: Math.round((performance.now() - hiddenAt) / 1000) });
    };
    document.addEventListener('visibilitychange', onVisibility);
    let odd = null;
    const timer = setInterval(() => {
      const video = selfView.current;
      if (!faceReader || !video?.videoWidth) return;
      const { faces } = faceReader(video);
      const now = faces === 0 ? 'no_face' : faces > 1 ? 'multiple_faces' : null;
      if (odd && odd.type !== now) {
        const seconds = Math.round((performance.now() - odd.since) / 1000);
        if (seconds >= 3) log.current.add(odd.type, { seconds });
        odd = null;
      }
      if (now && !odd) odd = { type: now, since: performance.now() };
    }, 700);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(timer);
    };
  }, [stage, faceReader]);

  const finished = async (results) => {
    const video = recording.current ? await recording.current.stop() : null;
    stream?.getTracks().forEach((track) => track.stop());
    setOutcome({
      results,
      size: video?.size ?? 0,
      videoUrl: video ? URL.createObjectURL(video) : null,
      events: log.current.entries,
    });
    setStage('done');
  };

  const downloadLog = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(outcome.events, null, 1)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: 'test-log.json' }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold">Live code test</h1>
        {stage === 'intro' ? (
          <div className="flex gap-3 text-sm font-bold">
            <button type="button" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} className="underline">
              {lang === 'en' ? 'हिंदी' : 'English'}
            </button>
            <Link to="/student" className="underline">Back</Link>
          </div>
        ) : stage === 'test' && stream ? (
          <video ref={selfView} autoPlay muted playsInline className="h-20 -scale-x-100 rounded-lg bg-black" />
        ) : null}
      </div>

      {!hasMouse ? (
        <p role="alert">This test needs a computer with a mouse or touchpad. Open this page on a computer.</p>
      ) : stage === 'intro' ? (
        <div className="space-y-4">
          <p>You will hear {steps.length} short instructions about a piece of code. Point or type before the timer ends. You can ask for each one to be repeated 3 times, and ask 3 questions about what an instruction means.</p>
          <p className="rounded-xl bg-[#EBF1FF] p-4 text-sm text-[#1B2559]">
            Your camera, microphone and what you do on this screen are recorded to check for cheating. Only a person can act on a flag. In this preview the recording stays on your computer and nothing is uploaded. Your voice is sent to Google, or to your browser’s speech service, so it can be understood and answered.
          </p>
          {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
          <button type="button" onClick={allow} className="min-h-11 rounded-xl bg-[#2554E8] px-5 font-bold text-white">
            I agree — turn on camera and microphone
          </button>
          {error && (
            <button type="button" onClick={() => begin(['camera', 'microphone'])} className="block text-sm underline">
              Continue without camera and microphone
            </button>
          )}
        </div>
      ) : stage === 'check' ? (
        <DeviceCheck lang={lang} stream={stream} faceReader={faceReader} onFaceReader={keepReader} onDone={begin} />
      ) : stage === 'test' ? (
        <Walkthrough lang={lang} steps={steps} log={log.current} stream={stream} onDone={finished} />
      ) : (
        <div className="space-y-4">
          <h2 className="font-display text-xl font-extrabold">
            {outcome.results.filter((r) => r.passed).length} of {steps.length} actions done in time
          </h2>
          <ul className="space-y-2">
            {outcome.results.map((r) => (
              <li key={r.id} className="rounded-xl border border-[#DDE5FA] p-3 text-sm">
                <b>{r.passed ? 'Done' : 'Missed'}</b> · {r.seconds}s · repeats {r.repeats}
                <div>{r.prompt}</div>
              </li>
            ))}
          </ul>
          <p className="text-sm">These results are a preview checked in your browser. They are not saved or scored.</p>
          {outcome.videoUrl && (
            <>
              <video src={outcome.videoUrl} controls className="w-80 rounded-xl bg-black" />
              <p className="text-sm">Recording: {(outcome.size / 1024 / 1024).toFixed(2)} MB (kept on this computer)</p>
            </>
          )}
          <button type="button" onClick={downloadLog} className="min-h-11 rounded-xl border border-[#2554E8] px-4 font-bold text-[#2554E8]">
            Download screen log
          </button>
        </div>
      )}
    </main>
  );
}
