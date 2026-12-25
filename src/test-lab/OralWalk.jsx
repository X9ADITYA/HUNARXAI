import { useEffect, useRef, useState } from 'react';
import { Mic, RotateCcw } from 'lucide-react';
import OralPicture from './OralPicture';
import { MAX_REPEATS } from './steps';
import { preload, recordAnswer, speak, stopSpeaking } from './voice';

const TEXT = {
  en: {
    title: (n, all) => `Question ${n} of ${all}`, cross: 'Cross question', listen: 'Listen…', speak: 'Speak now. I am listening.', sent: 'Got it.',
    done: 'I am done', replay: (n) => `Replay the question (${n} left)`, look: 'Please look at the screen.',
    checking: 'Checking your answers…', failed: 'Some answers could not be checked yet.', again: 'Try again', start: 'The question could not start.',
  },
  hi: {
    title: (n, all) => `सवाल ${n} / ${all}`, cross: 'Cross question', listen: 'सुनिए…', speak: 'अब बोलिए। मैं सुन रहा हूँ।', sent: 'ठीक है।',
    done: 'मेरा जवाब हो गया', replay: (n) => `सवाल फिर से सुनिए (${n} बाकी)`, look: 'कृपया स्क्रीन की तरफ़ देखिए।',
    checking: 'आपके जवाब जाँचे जा रहे हैं…', failed: 'कुछ जवाब अभी जाँचे नहीं जा सके।', again: 'फिर से कोशिश कीजिए', start: 'सवाल शुरू नहीं हो सका।',
  },
};
const SENT_MS = 900;

/** An oral test: the question is spoken with its picture, then the microphone starts by itself. */
export default function OralWalk({ lang, api, log, stream, camera, away, onDone }) {
  const t = TEXT[lang];
  const { steps } = api;
  const [index, setIndex] = useState(api.progress.index);
  const [asked, setAsked] = useState(0); // replays used on this question
  const [phase, setPhase] = useState('asking'); // asking | answering | sent | checking | failed | stuck
  const [piece, setPiece] = useState(-1); // of the question, being said
  const [left, setLeft] = useState(0);
  const [level, setLevel] = useState(0);
  const [written, setWritten] = useState(false); // only without a recording
  const answers = useRef(new Map()); // step id -> the sound, until the server has checked it
  const waiting = useRef(new Map()); // step id -> the check that is running
  const doneSpeaking = useRef(null);
  const step = steps[index];

  // Answers are checked while the next question is asked, so nobody waits.
  const send = (item, wav) => {
    answers.current.set(item.id, wav);
    waiting.current.set(item.id, api.speak(item.id, wav).then(({ passed, heard }) => {
      answers.current.delete(item.id);
      const at = steps.indexOf(item);
      api.progress.results = api.progress.results.map((old, i) => (i === at ? (passed ? 'done' : 'wrong') : old));
      api.progress.heard = { ...api.progress.heard, [item.id]: heard };
      if (heard) log.add('voice', { step: item.id, who: 'student', text: heard });
      log.add(passed ? 'step_done' : 'step_missed', { step: item.id });
    }).catch((error) => console.error('Answer not checked yet:', error.message)));
  };

  const settle = async (retry) => {
    setPhase('checking');
    if (retry) for (const [id, wav] of [...answers.current]) send(steps.find((item) => item.id === id), wav);
    await Promise.all(waiting.current.values());
    if (answers.current.size) setPhase('failed');
    else onDone();
  };

  useEffect(() => {
    steps.forEach((item) => item.say.forEach((part) => preload(part[lang], lang)));
  }, [steps, lang]);

  // One question from its first word to the end of the answer. A replay starts it afresh.
  useEffect(() => {
    if (phase !== 'asking') return undefined;
    const stop = new AbortController();
    const run = async () => {
      log.add('step_spoken', { step: step.id });
      setWritten(false);
      for (let i = 0; i < step.say.length; i++) {
        setPiece(i);
        preload(step.say[i][lang], lang).then((url) => !url && !stop.signal.aborted && setWritten(true));
        await speak(step.say[i][lang], lang);
        if (stop.signal.aborted) return;
      }
      setPiece(-1);
      await api.open(step.id);
      if (stop.signal.aborted) return;
      log.add('step_open', { step: step.id });
      setPhase('answering');
    };
    run().catch((error) => {
      if (stop.signal.aborted) return;
      console.error('Question not started:', error.message);
      setPhase('stuck');
    });
    return () => { stop.abort(); stopSpeaking(); };
  }, [phase, index]);

  useEffect(() => {
    if (phase !== 'answering') return undefined;
    const stop = new AbortController();
    const until = performance.now() + step.seconds * 1000;
    setLeft(step.seconds);
    const clock = setInterval(() => setLeft(Math.max(0, Math.ceil((until - performance.now()) / 1000))), 200);
    const finish = new AbortController();
    doneSpeaking.current = () => finish.abort();
    recordAnswer(stream, step.seconds, { stop: stop.signal, finish: finish.signal, onLevel: setLevel })
      .then((wav) => {
        if (stop.signal.aborted) return;
        send(step, wav);
        setPhase('sent');
      })
      .catch((error) => {
        if (stop.signal.aborted) return;
        console.error('Microphone failed:', error.message);
        setPhase('stuck');
      });
    return () => { stop.abort(); clearInterval(clock); };
  }, [phase, index]);

  useEffect(() => {
    if (phase !== 'sent') return undefined;
    const timer = setTimeout(() => {
      if (index + 1 === steps.length) { settle(false); return; }
      api.progress.index = index + 1;
      setIndex(index + 1);
      setAsked(0);
      setPhase('asking');
    }, SENT_MS);
    return () => clearTimeout(timer);
  }, [phase, index]);

  const replay = () => {
    log.add('repeat', { step: step.id });
    setAsked(asked + 1);
    setPhase('asking');
  };

  if (phase === 'checking' || phase === 'failed') {
    return (
      <div className="space-y-4 py-16 text-center">
        <p role="status" className="text-xl font-bold">{phase === 'checking' ? t.checking : t.failed}</p>
        {phase === 'failed' && <button type="button" onClick={() => settle(true)} className="min-h-11 rounded-xl bg-[#2554E8] px-6 font-bold text-white">{t.again}</button>}
      </div>
    );
  }

  const said = step.say[piece];
  return (
    <section className="space-y-3 rounded-2xl bg-[#0D1429] p-4 text-white sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="font-bold">{t.title(index + 1, steps.length)}{index % 2 === 1 && <span className="ml-2 rounded-full bg-[#FFD54A] px-3 py-1 text-sm text-[#0D1429]">{t.cross}</span>}</p>
        {camera}
      </div>
      <p role="alert" className="min-h-6 text-center font-bold text-[#FFD54A]">{away ? t.look : ''}</p>
      <OralPicture picture={step.visual} on={said?.on} link={step.say.slice(0, piece + 1).findLast((part) => part.link)?.link ?? (phase === 'asking' ? null : step.say.find((part) => part.link)?.link)} />
      {written && <p className="text-center">{step.prompt[lang]}</p>}
      <div className="flex min-h-24 flex-col items-center justify-center gap-2 text-center">
        {phase === 'answering' ? (
          <>
            <p role="status" className="flex items-center gap-2 text-xl font-extrabold">
              <Mic className="h-6 w-6 text-[#FF6B4A] motion-safe:animate-pulse" aria-hidden="true" />{t.speak} <span role="timer" className="tabular-nums">{left}</span>
            </p>
            <div className="h-3 w-64 overflow-hidden rounded-full bg-white/20" aria-hidden="true">
              <div className="h-full bg-[#0EA874]" style={{ width: `${Math.min(100, level * 350)}%` }} />
            </div>
          </>
        ) : <p role="status" className="text-xl font-extrabold">{phase === 'asking' ? t.listen : phase === 'sent' ? t.sent : t.start}</p>}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        {phase === 'stuck' && <button type="button" onClick={() => setPhase('asking')} className="min-h-12 rounded-xl bg-[#2554E8] px-6 font-bold">{t.again}</button>}
        <button type="button" disabled={phase !== 'answering' || asked >= MAX_REPEATS} onClick={replay}
          className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/50 px-5 font-bold disabled:opacity-40">
          <RotateCcw size={18} aria-hidden="true" />{t.replay(MAX_REPEATS - asked)}
        </button>
        <button type="button" disabled={phase !== 'answering'} onClick={() => doneSpeaking.current?.()} className="min-h-12 rounded-xl bg-[#2554E8] px-6 font-bold disabled:opacity-40">{t.done}</button>
      </div>
    </section>
  );
}
