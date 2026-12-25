import { useEffect, useRef, useState } from 'react';
import { connectAssistant } from './assistant';
import { asksToRepeat, MAX_REPEATS, SHOWN_CODE } from './steps';
import { canListen, listen, speak, stopSpeaking } from './voice';

const HOLD_MS = 600;
const PAUSE_MS = 2000;
const MAX_QUESTIONS = 3;
// The timer never stays paused longer than this: waiting for an answer, then during one.
const WAIT_MS = 8000;
const ANSWER_MS = 30000;

/** Splits a line so that the arguments in the first line can be pointed at. */
function CodeView({ hover }) {
  return SHOWN_CODE.trimEnd().split('\n').map((line, i) => {
    let content = line;
    if (i === 0) {
      content = line.split(/\b(orders|city)\b/).map((part, j) =>
        part === 'orders' || part === 'city' ? (
          <span key={j} {...hover('param')} className="rounded px-1 hover:bg-[#2554E8]">{part}</span>
        ) : part,
      );
    } else if (line.includes('total +=')) {
      const indent = line.slice(0, line.length - line.trimStart().length);
      content = <>{indent}<span {...hover('total')} className="rounded px-1 hover:bg-[#2554E8]">{line.trimStart()}</span></>;
    }
    return <div key={i} className="leading-9">{content}</div>;
  });
}

export default function Walkthrough({ lang, steps, log, stream, onDone }) {
  const [index, setIndex] = useState(0);
  const [asked, setAsked] = useState(0); // repeats used on this step
  const [phase, setPhase] = useState('speaking'); // speaking | open | done | missed
  const [left, setLeft] = useState(0);
  const [code, setCode] = useState(SHOWN_CODE);
  const results = useRef([]);
  const openedAt = useRef(0);
  const hold = useRef(null);
  const lastMove = useRef(0);
  const hovered = useRef(null); // what the pointer is on, even before the window opens
  const step = steps[index];

  // Voice help: connecting | on | off (off falls back to the browser's own recognition).
  const [voice, setVoice] = useState(stream ? 'connecting' : 'off');
  const [paused, setPaused] = useState(false);
  const [questions, setQuestions] = useState(0);
  const assistant = useRef(null);
  const pausedAt = useRef(0);
  const answering = useRef(false);
  const resumeTimer = useRef(null);
  const handlers = useRef({});
  const usingAssistant = voice === 'on' && questions < MAX_QUESTIONS;
  const ready = voice !== 'connecting'; // the first instruction waits for voice help

  const elapsed = () => ((pausedAt.current || performance.now()) - openedAt.current) / 1000;

  const resume = () => {
    clearTimeout(resumeTimer.current);
    answering.current = false;
    if (!pausedAt.current) return;
    openedAt.current += performance.now() - pausedAt.current;
    pausedAt.current = 0;
    setPaused(false);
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
      results.current[index] = { id: step.id, prompt: step.prompt[lang], passed, seconds, repeats: asked };
      log.add(passed ? 'step_done' : 'step_missed', { step: step.id, seconds, code });
      return passed ? 'done' : 'missed';
    });
  };

  const repeat = () => {
    if (phase !== 'open' || asked >= MAX_REPEATS) return;
    log.add('repeat', { step: step.id });
    setAsked(asked + 1);
    setPhase('speaking');
  };

  // Read through a ref, so the voice session always sees the current step.
  handlers.current = {
    onHeard: () => {
      if (!answering.current) pause(WAIT_MS);
    },
    onAnswering: () => {
      if (answering.current || phase !== 'open') return;
      answering.current = true;
      setQuestions((n) => n + 1);
      log.add('question_answered', { step: step.id });
      pause(ANSWER_MS);
    },
    onQuiet: resume,
    onRepeat: () => {
      resume();
      repeat();
    },
    onTranscript: (who, text) => log.add('voice', { step: step.id, who, text }),
    context: () => ({ instruction: step.prompt[lang], code, secondsPerStep: step.seconds }),
    onClosed: () => {
      resume();
      setVoice('off');
    },
  };

  useEffect(() => {
    if (!stream) return undefined;
    let active = true;
    const names = ['onHeard', 'onAnswering', 'onQuiet', 'onRepeat', 'onTranscript', 'context', 'onClosed'];
    const events = Object.fromEntries(names.map((name) => [name, (...args) => handlers.current[name](...args)]));
    connectAssistant(stream, lang, events)
      .then((connected) => {
        if (!active) return connected.close();
        assistant.current = connected;
        setVoice('on');
      })
      .catch((error) => {
        console.error('Voice help is off:', error.message);
        if (active) setVoice('off');
      });
    return () => {
      active = false;
      clearTimeout(resumeTimer.current);
      assistant.current?.close();
      assistant.current = null;
    };
  }, []);

  // A slow network must not hold up the test for long.
  useEffect(() => {
    if (voice !== 'connecting') return undefined;
    const timer = setTimeout(() => setVoice('off'), 12000);
    return () => clearTimeout(timer);
  }, [voice]);

  // The microphone reaches the assistant only while the answer window is open.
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
    speak(step.prompt[lang], lang).then(() => {
      if (!active) return;
      openedAt.current = performance.now();
      pausedAt.current = 0;
      setLeft(step.seconds);
      setPhase('open');
    });
    return () => { active = false; stopSpeaking(); };
  }, [phase, index, asked, ready]);

  useEffect(() => {
    if (phase !== 'open') return undefined;
    const timer = setInterval(() => {
      if (pausedAt.current) return;
      const remaining = step.seconds - elapsed();
      setLeft(Math.max(0, Math.ceil(remaining)));
      if (remaining <= 0) finish(false);
    }, 200);
    return () => clearInterval(timer);
  }, [phase, index, asked]);

  useEffect(() => {
    // With voice help on, it handles "please repeat" itself.
    if (phase !== 'open' || usingAssistant || voice === 'connecting') return undefined;
    let heard = false;
    return listen(lang, (text) => {
      if (!heard && asksToRepeat(text)) {
        heard = true;
        repeat();
      }
    });
  }, [phase, index, asked, usingAssistant, voice]);

  // The pointer may already be resting on the target when the window opens.
  useEffect(() => {
    if (phase !== 'open' || step.kind !== 'point' || hovered.current !== step.target) return undefined;
    const timer = setTimeout(() => finish(true), HOLD_MS);
    return () => clearTimeout(timer);
  }, [phase, index, asked]);

  // An edit counts once the code is right and typing has paused.
  useEffect(() => {
    if (phase !== 'open' || step.kind !== 'edit' || !step.check(code)) return undefined;
    const timer = setTimeout(() => finish(true), 700);
    return () => clearTimeout(timer);
  }, [code, phase]);

  useEffect(() => {
    if (phase !== 'done' && phase !== 'missed') return undefined;
    clearTimeout(hold.current);
    const timer = setTimeout(() => {
      if (index + 1 === steps.length) return onDone(results.current);
      setIndex(index + 1);
      setAsked(0);
      setPhase('speaking');
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  const hover = (target) => ({
    onPointerEnter: () => {
      hovered.current = target;
      if (phase !== 'open' || step.target !== target) return;
      hold.current = setTimeout(() => finish(true), HOLD_MS);
    },
    onPointerLeave: () => {
      hovered.current = null;
      clearTimeout(hold.current);
    },
  });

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
    <div className="space-y-4" onPointerMove={track}>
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
          disabled={phase === 'done' || phase === 'missed'}
          onChange={(e) => setCode(e.target.value)}
          onPaste={(e) => {
            e.preventDefault();
            log.add('paste_blocked', { length: e.clipboardData.getData('text').length });
          }}
          className="h-64 w-full rounded-2xl bg-[#0D1429] p-4 font-mono text-base leading-8 text-[#E8EDFF]"
        />
      ) : (
        <pre className="overflow-x-auto rounded-2xl bg-[#0D1429] p-4 font-mono text-base text-[#E8EDFF] select-none">
          <CodeView hover={hover} />
        </pre>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={repeat} disabled={phase !== 'open' || asked >= MAX_REPEATS} className="min-h-11 rounded-xl border border-[#2554E8] px-4 font-bold text-[#2554E8] disabled:opacity-40">
          Repeat ({MAX_REPEATS - asked} left)
        </button>
        <span className="text-sm opacity-70">
          {voice === 'connecting' && 'Connecting voice help…'}
          {usingAssistant && `Confused? Just ask. The timer pauses. ${MAX_QUESTIONS - questions} questions left.`}
          {!usingAssistant && voice !== 'connecting' && (canListen()
            ? `${voice === 'on' ? 'No questions left. ' : 'Voice help is off. '}You can still say “please repeat”.`
            : 'This browser cannot hear you, so use the button.')}
        </span>
        {phase === 'done' && <span className="font-bold text-[#0EA874]">Done</span>}
        {phase === 'missed' && <span className="font-bold text-[#D94618]">Time is up</span>}
      </div>
    </div>
  );
}
