import { useEffect, useRef, useState } from 'react';
import { connectAssistant } from './assistant';
import { MAX_REPEATS, words } from './steps';
import { speak, stopSpeaking } from './voice';

const HOLD_MS = 600;
const PAUSE_MS = 2000;
const MAX_QUESTIONS = 8;
// The timer never stays paused longer than this: waiting for an answer, then during one.
const WAIT_MS = 8000;
const ANSWER_MS = 45000;
// After an answer: a moment to ask more, then at least this long to do the step.
const FOLLOW_UP_MS = 2500;
const FRESH_SECONDS = 10;
// A sound alone holds the timer briefly, until the words arrive.
const SOUND_MS = 2500;
const MAX_SOUND_MS = 10000;
const MAX_RECONNECTS = 3;
const REFUSAL = {
  en: 'I can’t tell you that, finding it is part of the test. I can explain what the question means.',
  hi: 'यह मैं नहीं बता सकती, इसे ढूँढना टेस्ट का हिस्सा है। मैं सवाल का मतलब समझा सकती हूँ।',
};

/** Every word and line can be pointed at; only the server knows which one counts. */
function CodeView({ code }) {
  return code.trimEnd().split('\n').map((line, i) => (
    <div key={i} data-pos={String(i + 1)} className="leading-9">
      {words(line, i + 1).map((word) => (word.pos ? (
        <span key={word.pos} data-pos={word.pos} className="rounded hover:bg-[#2554E8]">{word.text}</span>
      ) : word.text))}
    </div>
  ));
}

export default function Walkthrough({ lang, api, log, stream, onDone }) {
  const steps = api.steps;
  const [index, setIndex] = useState(0);
  const [asked, setAsked] = useState(0); // repeats used on this step
  const [phase, setPhase] = useState('speaking'); // speaking | open | done | missed
  const [left, setLeft] = useState(0);
  const [code, setCode] = useState(api.code);
  const [problem, setProblem] = useState('');
  const codeRef = useRef(api.code);
  const goodCode = useRef(api.code); // the last code the server accepted
  const pausedTotal = useRef(0);
  const pending = useRef(null); // the answer being checked
  const openedAt = useRef(0);
  const hold = useRef(null);
  const lastMove = useRef(0);
  const hovered = useRef(null); // what the pointer is on, even before the window opens
  const step = steps[index];

  // Voice help: connecting | on | again (reconnecting) | off (only the Repeat button is left).
  const [voice, setVoice] = useState(stream ? 'connecting' : 'off');
  const [paused, setPaused] = useState(false);
  const [questions, setQuestions] = useState(0);
  const [chat, setChat] = useState([]); // finished lines: { who, text }
  const [now, setNow] = useState({ student: '', assistant: '' }); // lines still being spoken
  const [talk, setTalk] = useState(''); // '' | hearing | answering
  const chatEnd = useRef(null);
  const reconnects = useRef(0);
  const assistant = useRef(null);
  const pausedAt = useRef(0);
  const answering = useRef(false);
  const answered = useRef(false); // got an answer since the timer last ran
  const soundSince = useRef(0);
  const resumeTimer = useRef(null);
  const handlers = useRef({});
  const usingAssistant = voice === 'on' && questions < MAX_QUESTIONS;
  const ready = voice !== 'connecting'; // the first instruction waits for voice help

  const elapsed = () => ((pausedAt.current || performance.now()) - openedAt.current) / 1000;

  const resume = () => {
    clearTimeout(resumeTimer.current);
    answering.current = false;
    setTalk('');
    if (!pausedAt.current) return;
    openedAt.current += performance.now() - pausedAt.current;
    pausedTotal.current += performance.now() - pausedAt.current;
    pausedAt.current = 0;
    setPaused(false);
    soundSince.current = 0;
    if (!answered.current) return;
    // Nobody should hear an explanation and then have one second left.
    answered.current = false;
    const missing = Math.min(step.seconds, FRESH_SECONDS) - (step.seconds - elapsed());
    if (missing > 0) {
      openedAt.current += missing * 1000;
      pausedTotal.current += missing * 1000;
    }
  };

  const pause = (limit) => {
    if (phase !== 'open') return;
    if (!pausedAt.current) {
      pausedAt.current = performance.now();
      setPaused(true);
    }
    clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(resume, limit);
  };

  const finish = (passed) => {
    setPhase((now) => {
      if (now !== 'open') return now;
      const seconds = Math.round(elapsed() * 10) / 10;
      log.add(passed ? 'step_done' : 'step_missed', { step: step.id, seconds, code });
      return passed ? 'done' : 'missed';
    });
  };

  // The server decides whether the action was done, and keeps the time.
  const submit = (answer) => {
    const paused = pausedTotal.current + (pausedAt.current ? performance.now() - pausedAt.current : 0);
    pending.current = api.answer(step.id, { ...answer, pausedSeconds: Math.round(paused / 100) / 10 })
      .then((passed) => {
        setProblem('');
        if (!passed) return;
        if (answer.code !== undefined) goodCode.current = answer.code;
        finish(true);
      })
      .catch((error) => setProblem(`Could not reach the server: ${error.message}`));
    return pending.current;
  };

  const repeat = () => {
    if (phase !== 'open' || asked >= MAX_REPEATS) return;
    log.add('repeat', { step: step.id });
    setAsked(asked + 1);
    setPhase('speaking');
  };

  // Read through a ref, so the voice session always sees the current step.
  handlers.current = {
    onSound: () => {
      if (answering.current || phase !== 'open') return;
      // Words already heard, or an answer just given, hold the timer for longer than this.
      if (pausedAt.current && !soundSince.current) return;
      soundSince.current ||= performance.now();
      if (performance.now() - soundSince.current < MAX_SOUND_MS) {
        setTalk('hearing');
        pause(SOUND_MS);
      }
    },
    onHeard: (text) => {
      setNow((lines) => ({ ...lines, student: text }));
      soundSince.current = 0;
      if (!answering.current) pause(WAIT_MS);
    },
    onAnswering: () => {
      if (answering.current || phase !== 'open') return;
      answering.current = true;
      answered.current = true;
      setTalk('answering');
      setQuestions((n) => n + 1);
      log.add('question_answered', { step: step.id });
      pause(ANSWER_MS);
    },
    onQuiet: () => {
      const wasAnswering = answering.current;
      answering.current = false;
      setTalk('');
      if (wasAnswering) pause(FOLLOW_UP_MS);
      else resume();
    },
    onSaying: (text) => setNow((lines) => ({ ...lines, assistant: text })),
    onBlocked: (text) => {
      log.add('answer_blocked', { step: step.id, text });
      setNow((lines) => ({ ...lines, assistant: '' }));
      setChat((lines) => [...lines, { who: 'assistant', text: REFUSAL[lang] }]);
    },
    onTranscript: (who, text) => {
      log.add('voice', { step: step.id, who, text });
      setNow((lines) => ({ ...lines, [who]: '' }));
      setChat((lines) => [...lines, { who, text }]);
    },
    // Never the code: the helper cannot give away what it does not know.
    context: () => ({ instruction: step.prompt[lang], secondsPerStep: step.seconds }),
    onClosed: (reason) => {
      log.add('voice_closed', { step: step.id, reason });
      resume();
      assistant.current?.close();
      assistant.current = null;
      setVoice(reconnects.current++ < MAX_RECONNECTS ? 'again' : 'off');
    },
  };

  const connecting = voice === 'connecting' || voice === 'again';
  useEffect(() => {
    if (!stream || !connecting) return undefined;
    let active = true;
    let mine = null;
    const names = ['onSound', 'onHeard', 'onAnswering', 'onQuiet', 'onTranscript', 'onSaying', 'onBlocked', 'context', 'onClosed'];
    const events = Object.fromEntries(names.map((name) => [name, (...args) => handlers.current[name](...args)]));
    // Each new token is for the next model, in case one is out of free allowance.
    const connect = () => connectAssistant(stream, lang, api.voiceToken, events);
    connect()
      .catch((error) => {
        if (!active) throw error;
        console.warn(error.message);
        return connect();
      })
      .then((connected) => {
        if (!active) return connected.close();
        mine = connected;
        assistant.current = connected;
        setVoice('on');
      })
      .catch((error) => {
        console.error('Voice help is off:', error.message);
        if (active) setVoice('off');
      });
    // Once connected, the session outlives this effect: see the next one.
    return () => { if (!mine) active = false; };
  }, [connecting]);

  useEffect(() => () => {
    clearTimeout(resumeTimer.current);
    assistant.current?.close();
    assistant.current = null;
  }, []);

  useEffect(() => { chatEnd.current?.scrollIntoView({ block: 'nearest' }); }, [chat, now, talk]);

  // A slow network must not hold up the test for long.
  useEffect(() => {
    if (!connecting) return undefined;
    const timer = setTimeout(() => setVoice('off'), 15000);
    return () => clearTimeout(timer);
  }, [connecting]);

  // Not on every render: telling it anything during an answer would cut the answer off.
  useEffect(() => {
    if (phase === 'open' && voice === 'on') assistant.current?.setInstruction(step.prompt[lang]);
  }, [phase, voice]);

  // The microphone reaches the assistant while the answer window is open, plus what was said just before.
  useEffect(() => {
    assistant.current?.setListening(phase === 'open' && questions < MAX_QUESTIONS);
    if (phase !== 'open') {
      assistant.current?.stopTalking();
      resume();
    }
  }, [phase, voice, questions]);

  // Say the instruction, then open the answer window.
  useEffect(() => {
    if (phase !== 'speaking' || !ready) return undefined;
    let active = true;
    log.add('step_spoken', { step: step.id });
    speak(step.prompt[lang], lang)
      .then(() => active && api.open(step.id))
      .then(() => {
        if (!active) return;
        openedAt.current = performance.now();
        pausedAt.current = 0;
        pausedTotal.current = 0;
        pending.current = null;
        setProblem('');
        setLeft(step.seconds);
        setPhase('open');
      })
      .catch((error) => {
        if (!active) return;
        setProblem(`Could not start this step: ${error.message}`);
        setPhase('missed');
      });
    return () => { active = false; stopSpeaking(); };
  }, [phase, index, asked, ready]);

  useEffect(() => {
    if (phase !== 'open') return undefined;
    const timer = setInterval(() => {
      if (pausedAt.current) return;
      const remaining = step.seconds - elapsed();
      setLeft(Math.max(0, Math.ceil(remaining)));
      if (remaining > 0) return;
      clearInterval(timer);
      // Send what is typed now, and let an answer already on its way arrive first.
      const last = step.kind === 'edit' ? submit({ code: codeRef.current }) : pending.current;
      Promise.resolve(last).finally(() => finish(false));
    }, 200);
    return () => clearInterval(timer);
  }, [phase, index, asked]);

  // The pointer may already be resting on a word when the window opens.
  useEffect(() => {
    if (phase !== 'open' || step.kind !== 'point' || !hovered.current) return undefined;
    const timer = setTimeout(() => submit({ target: hovered.current }), HOLD_MS);
    return () => clearTimeout(timer);
  }, [phase, index, asked]);

  // An edit is checked once typing has paused.
  useEffect(() => {
    if (phase !== 'open' || step.kind !== 'edit') return undefined;
    const timer = setTimeout(() => submit({ code }), 700);
    return () => clearTimeout(timer);
  }, [code, phase]);

  useEffect(() => {
    if (phase !== 'done' && phase !== 'missed') return undefined;
    clearTimeout(hold.current);
    const timer = setTimeout(() => {
      if (index + 1 === steps.length) return onDone();
      // A missed or half-typed edit must not spoil the next step.
      codeRef.current = goodCode.current;
      setCode(goodCode.current);
      setIndex(index + 1);
      setAsked(0);
      setPhase('speaking');
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  const pointAt = (pos) => {
    if (pos === hovered.current) return;
    hovered.current = pos;
    clearTimeout(hold.current);
    if (!pos || phase !== 'open' || step.kind !== 'point') return;
    hold.current = setTimeout(() => submit({ target: pos }), HOLD_MS);
  };

  const track = (event) => {
    if (performance.now() - lastMove.current < 200) return;
    lastMove.current = performance.now();
    const box = event.currentTarget.getBoundingClientRect();
    log.add('pointer', {
      x: Math.round(((event.clientX - box.left) / box.width) * 1000) / 1000,
      y: Math.round(((event.clientY - box.top) / box.height) * 1000) / 1000,
    });
  };

  const editing = step.kind === 'edit';

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
    <div className="min-w-0 space-y-4" onPointerMove={track}>
      <div className="flex items-center justify-between text-sm font-bold">
        <span>Step {index + 1} of {steps.length}</span>
        <span role="timer" className="text-2xl tabular-nums">{phase === 'open' ? `${paused ? '⏸ ' : ''}${left}s` : '—'}</span>
      </div>
      <p className="text-xl font-extrabold" aria-live="polite">{step.prompt[lang]}</p>
      {editing ? (
        <textarea
          value={code}
          spellCheck={false}
          autoFocus
          aria-label="Code editor"
          readOnly={phase === 'done' || phase === 'missed'}
          onChange={(e) => {
            codeRef.current = e.target.value;
            setCode(e.target.value);
          }}
          onPaste={(e) => {
            e.preventDefault();
            log.add('paste_blocked', { length: e.clipboardData.getData('text').length });
          }}
          className="h-64 w-full rounded-2xl bg-[#0D1429] p-4 font-mono text-base leading-8 text-[#E8EDFF]"
        />
      ) : (
        <pre
          onPointerOver={(e) => pointAt(e.target.closest('[data-pos]')?.dataset.pos ?? null)}
          onPointerLeave={() => pointAt(null)}
          className="overflow-x-auto rounded-2xl bg-[#0D1429] p-4 font-mono text-base text-[#E8EDFF] select-none">
          <CodeView code={api.code} />
        </pre>
      )}
      {problem && <p role="alert" className="text-sm font-bold text-[#D94618]">{problem}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={repeat} disabled={phase !== 'open' || asked >= MAX_REPEATS} className="min-h-11 rounded-xl border border-[#2554E8] px-4 font-bold text-[#2554E8] disabled:opacity-40">
          Repeat ({MAX_REPEATS - asked} left)
        </button>
        <span className="text-sm opacity-70">
          {connecting && (voice === 'again' ? 'Voice help dropped. Reconnecting…' : 'Connecting voice help…')}
          {usingAssistant && `Confused? Just ask. The timer pauses. ${MAX_QUESTIONS - questions} questions left.`}
          {!usingAssistant && !connecting && `${voice === 'on' ? 'No questions left.' : 'Voice help is off.'} Use the button to hear it again.`}
        </span>
        {phase === 'done' && <span className="font-bold text-[#0EA874]">Done</span>}
        {phase === 'missed' && <span className="font-bold text-[#D94618]">Time is up</span>}
      </div>
    </div>
    <aside aria-label="Conversation" className="flex h-80 flex-col rounded-2xl border border-current/15 p-4 text-sm lg:h-[30rem]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-extrabold">Conversation</h2>
        <span role="status" className="font-bold text-[#2554E8]">
          {talk === 'hearing' && 'Hearing you…'}
          {talk === 'answering' && 'Answering…'}
          {!talk && usingAssistant && phase === 'open' && 'Listening'}
          {!talk && usingAssistant && phase === 'speaking' && 'Reading the question'}
        </span>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto">
        {!chat.length && !now.student && !now.assistant && (
          <p className="opacity-70">What you say, and the answer, appear here. Speak in Hindi or English.</p>
        )}
        {[...chat, ...['student', 'assistant'].filter((who) => now[who]).map((who) => ({ who, text: now[who] }))].map((line, i) => (
          <p key={i}>
            <span className="block text-xs font-bold opacity-70">{line.who === 'student' ? 'You' : 'Helper'}</span>
            {line.text}
          </p>
        ))}
        <div ref={chatEnd} />
      </div>
    </aside>
    </div>
  );
}
