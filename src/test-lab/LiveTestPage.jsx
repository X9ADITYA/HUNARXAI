import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import DeviceCheck from './DeviceCheck';
import Walkthrough from './Walkthrough';
import OralWalk from './OralWalk';
import { createAwayCheck } from './face';
import { isOral } from './steps';
import { createLog, startRecording } from './recorder';
import { startLiveTest } from './api';
import { preload } from './voice';
import NextInJob from '../tests/NextInJob';
import { percentOf } from '../tests/logic';

const storedLang = () => {
  try { return JSON.parse(localStorage.getItem('benchwork_v2_lang')) === 'hi' ? 'hi' : 'en'; } catch { return 'en'; }
};

export default function LiveTestPage() {
  const [stage, setStage] = useState('intro'); // intro | check | test | submit | saving | done
  const [lang, setLang] = useState(storedLang);
  const [stream, setStream] = useState(null);
  const [error, setError] = useState('');
  const [blocked, setBlocked] = useState(false); // camera or microphone refused
  const [faceReader, setFaceReader] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [api, setApi] = useState(null);
  const sent = useRef(0); // log entries the server already has
  const log = useRef(null);
  const recording = useRef(null);
  const selfView = useRef(null);
  const keepReader = useCallback((reader) => setFaceReader(() => reader), []);
  const jobId = new URLSearchParams(window.location.search).get('job'); // taken for this job
  const oral = isOral(new URLSearchParams(window.location.search).get('test'));
  const [away, setAway] = useState(false); // not looking at the screen, in an oral test
  const hasMouse = oral || window.matchMedia('(pointer: fine)').matches;

  useEffect(() => () => stream?.getTracks().forEach((track) => track.stop()), [stream]);
  useEffect(() => () => outcome?.videoUrl && URL.revokeObjectURL(outcome.videoUrl), [outcome]);
  useEffect(() => {
    if (selfView.current) selfView.current.srcObject = stream;
  }, [stream, stage]);

  // The server issues the test before the camera is turned on, so a problem shows early.
  const prepare = async () => {
    try {
      const started = api ?? (await startLiveTest(lang, new URLSearchParams(window.location.search).get('test') ?? undefined));
      setApi(started);
      if (!oral) started.steps.forEach((step) => preload(step.prompt[lang], lang));
      return started;
    } catch (problem) {
      setError(`The test cannot start: ${problem.message}`);
      return null;
    }
  };

  const allow = async () => {
    setError('');
    setBlocked(false);
    if (!(await prepare())) return;
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, frameRate: 15 },
        audio: true,
      });
      setStream(media);
      setStage('check');
    } catch {
      setBlocked(true);
      setError(`The camera or microphone is blocked. Allow them in the browser${oral ? ' to take this test' : ', or continue without them'}.`);
    }
  };

  const begin = async (skipped) => {
    const started = await prepare();
    if (!started) return;
    log.current = createLog();
    sent.current = 0;
    if (skipped.length) log.current.add('check_skipped', { checks: skipped });
    recording.current = stream ? startRecording(stream, started.upload) : null;
    log.current.add(recording.current ? 'camera_on' : 'camera_off');
    setStage('test');
  };

  const flushLog = useCallback(async () => {
    const entries = log.current.entries.slice(sent.current, sent.current + 500);
    if (!entries.length) return;
    const upTo = sent.current + entries.length;
    await api.events(entries);
    sent.current = Math.max(sent.current, upTo); // two of these may run at once
    if (sent.current < log.current.entries.length) await flushLog();
  }, [api]);

  useEffect(() => {
    if (stage !== 'test') return undefined;
    const timer = setInterval(() => flushLog().catch((e) => console.error('Log not sent yet:', e.message)), 10_000);
    return () => clearInterval(timer);
  }, [stage, flushLog]);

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
    const isAway = createAwayCheck();
    let awaySince = 0;
    const timer = setInterval(() => {
      const video = selfView.current;
      if (!faceReader || !video?.videoWidth) return;
      const look = faceReader(video);
      const { faces } = look;
      if (oral) {
        const gone = isAway(look);
        const seconds = awaySince ? Math.round((performance.now() - awaySince) / 1000) : 0;
        if (gone && !awaySince) awaySince = performance.now();
        if (!gone) {
          if (seconds >= 2 && faces) log.current.add('looked_away', { seconds });
          awaySince = 0;
        }
        setAway(gone && seconds >= 1);
      }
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

  // Leaving now would lose the attempt, so the browser asks first.
  useEffect(() => {
    if (!['test', 'submit', 'saving'].includes(stage)) return undefined;
    const ask = (event) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [stage]);

  // All steps are over: nothing more is recorded, and what is left is sent while the student reads.
  const stepsOver = () => {
    setStage('submit');
    recording.current?.stop().catch((e) => console.error('Recording not closed:', e.message));
    stream?.getTracks().forEach((track) => track.stop());
    flushLog().catch((e) => console.error('Log not sent yet:', e.message));
  };

  const finished = async () => {
    setStage('saving');
    setError('');
    try {
      // Stopping twice is safe: it returns the same pieces.
      const video = recording.current ? await recording.current.stop() : null;
      await flushLog();
      const saved = await api.finish(video?.pieces ?? 0);
      setOutcome({
        ...saved,
        videoUrl: video?.video.size ? URL.createObjectURL(video.video) : null,
        events: log.current.entries,
      });
      setStage('done');
    } catch (problem) {
      setError(`Your test is not saved yet: ${problem.message}`);
    }
  };

  const downloadLog = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(outcome.events, null, 1)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: 'test-log.json' }).click();
    URL.revokeObjectURL(url);
  };

  const hi = lang === 'hi';
  const answered = api?.progress.results.filter((result) => result === 'done' || result === 'wrong').length;

  return (
    <main className={`mx-auto px-4 ${stage === 'test' ? 'max-w-5xl' : 'max-w-3xl py-8'}`}>
      {stage !== 'test' && <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold">{oral ? 'Oral test' : 'Live code test'}</h1>
        {stage === 'intro' ? (
          <div className="flex gap-3 text-sm font-bold">
            <button type="button" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} className="underline">
              {lang === 'en' ? 'हिंदी' : 'English'}
            </button>
            <Link to="/student/tests" className="underline">Back</Link>
          </div>
        ) : null}
      </div>}

      {!hasMouse ? (
        <p role="alert">This test needs a computer with a mouse or touchpad. Open this page on a computer.</p>
      ) : stage === 'intro' ? (
        <div className="space-y-4">
          {oral ? (
            <p>You will see a picture and hear 4 short questions about it. When the voice says “this node”, that node lights up. After each question the microphone starts by itself: answer aloud, in English or Hindi. There is no typing, so keep your face in the camera and look at the screen. You have 25 seconds for each answer, and you can replay each question 3 times. It goes on when you stop speaking, or when you press “I am done”.</p>
          ) : <p>You will hear 4 short instructions about a piece of code. They are only spoken, not written, so listen carefully; a small animation shows the kind of action. Click the right place and press “Submit answer”, or type in the code, before the timer ends. You can change what you clicked until you submit it. If you have not submitted when the timer ends, the word you selected, or the one under your mouse, is your answer. You can hear each one again 3 times, and ask up to 3 doubts about each one: press “Ask a doubt”, speak, then press “Send”. The timer is paused meanwhile.</p>}
          <p className="rounded-xl bg-[#EBF1FF] p-4 text-sm text-[#1B2559]">
            Your camera, microphone and what you do on this screen are recorded to check for cheating. Google’s AI looks at the recording and only marks things for a person to check. Only a person can act on a flag. The recording and the log of your actions are uploaded to the test server and kept there. Your voice is sent to Google and Sarvam AI, so it can be understood and answered.
          </p>
          {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
          <button type="button" onClick={allow} className="min-h-11 rounded-xl bg-[#2554E8] px-5 font-bold text-white">
            I agree — turn on camera and microphone
          </button>
          {blocked && !oral && (
            <button type="button" onClick={() => begin(['camera', 'microphone'])} className="block text-sm underline">
              Continue without camera and microphone
            </button>
          )}
        </div>
      ) : stage === 'check' ? (
        <DeviceCheck lang={lang} hear={api.hear} stream={stream} faceReader={faceReader} onFaceReader={keepReader} onDone={begin} />
      ) : stage === 'test' && oral ? (
        <OralWalk lang={lang} api={api} log={log.current} stream={stream} away={away} onDone={stepsOver}
          camera={<video ref={selfView} autoPlay muted playsInline className="self-view" />} />
      ) : stage === 'test' ? (
        <Walkthrough
          lang={lang}
          api={api}
          log={log.current}
          stream={stream}
          onDone={stepsOver}
          camera={stream && <video ref={selfView} autoPlay muted playsInline className="self-view" />}
        />
      ) : stage === 'submit' ? (
        <div className="space-y-5 rounded-2xl border border-[#DDE5FA] bg-white p-8 text-center text-[#1B2559]">
          <h2 className="font-display text-2xl font-extrabold">{hi ? 'सारे स्टेप पूरे हो गए' : 'You have finished all steps'}</h2>
          <p>{hi ? `आपने ${api.steps.length} में से ${answered} स्टेप के जवाब दिए।` : `You answered ${answered} of ${api.steps.length} steps.`}</p>
          <button type="button" autoFocus onClick={finished} className="min-h-14 rounded-xl bg-[#2554E8] px-8 text-lg font-extrabold text-white">
            {hi ? 'टेस्ट सबमिट कीजिए' : 'Submit my test'}
          </button>
          <p className="text-sm">{hi ? 'आपके जवाब, रिकॉर्डिंग और माउस मूवमेंट एडमिन के पास जाएँगे।' : 'Your answers, recording and mouse movements go to the admin.'}</p>
        </div>
      ) : stage === 'saving' ? (
        <div className="space-y-3">
          <p role="status">{error || 'Saving your recording…'}</p>
          {error && (
            <button type="button" onClick={finished} className="min-h-11 rounded-xl bg-[#2554E8] px-5 font-bold text-white">
              Try saving again
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-extrabold text-[#0B7A55]">{hi ? 'सबमिट हो गया' : 'Submitted'}</h2>
          <h3 className="font-display text-xl font-extrabold">
            Your score: {percentOf(outcome.results)}% · {outcome.results.filter((r) => r.passed).length} of {outcome.results.length} {oral ? 'answers right' : 'actions done in time'}
          </h3>
          <ul className="space-y-2">
            {outcome.results.map((r) => (
              <li key={r.id} className="rounded-xl border border-[#DDE5FA] p-3 text-sm">
                <b>{oral ? (r.passed ? 'Right' : 'Not right') : r.passed ? 'Done' : 'Missed'}</b>{r.seconds !== null && ` · ${r.seconds}s`} · repeats {r.repeats}
                <div>{r.prompt[lang]}</div>
                {oral && <div className="mt-1 opacity-80">{hi ? 'आपने कहा' : 'You said'}: “{api.progress.heard[r.id] || '…'}”</div>}
              </li>
            ))}
          </ul>
          <p className="text-sm">Checked and saved by the server. 3 of 4 passes the test. The automatic check of your recording takes a minute or two.</p>
          {jobId && <NextInJob jobId={jobId} />}
          <Link to="/student/tests" className="block font-bold text-[#2554E8] underline">See all tests and scores</Link>
          {outcome.videoUrl && (
            <>
              <video src={outcome.videoUrl} controls className="w-80 rounded-xl bg-black" />
              <p className="text-sm">Recording saved on the server: {(outcome.recording.bytes / 1024 / 1024).toFixed(2)} MB
                {outcome.recording.missing > 0 && ` (${outcome.recording.missing} pieces did not arrive)`}</p>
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
