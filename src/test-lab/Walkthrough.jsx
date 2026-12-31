import { useEffect, useRef, useState } from 'react';
import { connectAssistant, spokenLang } from './assistant';
import { refusal as REFUSAL } from './checks.json';
import { answerAtEnd, MAX_REPEATS, nearestWord, words } from './steps';
import { ActionDemo, demoFor, StepDots, StepMoment, TimerBall } from './StepVisuals';
import Subtitles from './Subtitles';
import { preload, speak, stopSpeaking } from './voice';

const SAMPLE_MS = 100; // of the mouse position, for the replay
const RESULT_MS = 1500; // how long "Done" stays
const NEXT_MS = 1400; // then the number of the next step
const MAX_DOUBTS = 3; // for each step
// The timer is paused while a doubt is asked, but never longer than this at each stage.
const ASK_MS = 30000; // then it is sent by itself
const WAIT_MS = 15000;
const ANSWER_MS = 45000;
const AFTER_MS = 800;
// After an answer there is at least this long, or half the step's time if that is more.
const FRESH_SECONDS = 10;
const MAX_RECONNECTS = 3;

/** Where the mouse is in the code: `line` 0 is the top of the first line, `col` counts characters. */
function placeIn(box, { clientX, clientY }) {
  const style = getComputedStyle(box);
  const rect = box.getBoundingClientRect();
  const pen = (placeIn.pen ??= document.createElement('canvas').getContext('2d'));
  pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const letter = pen.measureText('0'.repeat(50)).width / 50;
  const round = (n) => Math.round(n * 100) / 100;
  return {
    line: round((clientY - rect.top - box.clientTop - parseFloat(style.paddingTop) + box.scrollTop) / parseFloat(style.lineHeight)),
    col: round((clientX - rect.left - box.clientLeft - parseFloat(style.paddingLeft) + box.scrollLeft) / letter),
  };
}

/** The word a mouse event means, or null outside every line. Beside a word, it is the nearest one. */
function wordAt(code, box, { target, clientX, clientY }) {
  const found = target.closest('[data-pos]')?.dataset.pos;
  if (!found) return null;
  const place = placeIn(box, { clientX, clientY });
  const [number, column] = found.split(':');
  const word = column ? found : nearestWord(code.split('\n')[number - 1], Number(number), place.col);
  return word && { ...place, target: word };
}

/** Every word and line can be selected; only the server knows which one counts. */
function CodeView({ code, selected }) {
  return code.trimEnd().split('\n').map((line, i) => (
    <div key={i} data-pos={String(i + 1)} className="code-line">
      {words(line, i + 1).map((word) => (word.pos ? (
        <span key={word.pos} data-pos={word.pos} className={`rounded ${selected === word.pos ? 'is-selected' : 'hover:bg-[#2554E8]'}`}>{word.text}</span>
      ) : word.text))}
    </div>
  ));
}

export default function Walkthrough({ lang, api, log, stream, camera, onDone }) {
  const steps = api.steps;
  // A redrawn page goes on from where the student was.
  const from = useRef(api.progress).current;
  const [index, setIndex] = useState(() => Math.min(from.index + (from.results[from.index] ? 1 : 0), steps.length - 1));
  const [asked, setAsked] = useState(from.asked); // repeats used on this step
  const [phase, setPhase] = useState('next'); // next | speaking | open | done | missed | wrong
  const [results, setResults] = useState(from.results);
  const [noAudio, setNoAudio] = useState(false); // the one case where the question is written out
  const [left, setLeft] = useState(0);
  const [code, setCode] = useState(from.code);
  const [problem, setProblem] = useState('');
  const codeRef = useRef(from.code);
  const goodCode = useRef(from.code); // the last code the server accepted
  const pausedTotal = useRef(0);
  const pending = useRef(null); // the answer being checked
  const openedAt = useRef(0);
  const [selected, setSelected] = useState(null); // the place chosen on this step, not sent yet
  const chosen = useRef(null); // the same, for the timer
  const under = useRef(null); // the last mouse event over the code
  const [checking, setChecking] = useState(false); // the submitted place is being checked
  const busy = useRef(false); // the same, at once
  const lastTyped = useRef(from.code); // the code in the log
  const codeBox = useRef(null);
  const lastMove = useRef(0);
  const step = steps[index];

  // Voice help: connecting | on | again (reconnecting) | off (only the Repeat button is left).
  const [voice, setVoice] = useState(stream ? 'connecting' : 'off');
  const [paused, setPaused] = useState(false);
  const [questions, setQuestions] = useState(from.results[from.index] ? 0 : from.questions); // doubts asked on this step
  const [line, setLine] = useState(null); // the subtitle: { id, who, text, timed }
  const lineDone = useRef(true); // the next words start a new subtitle
  const [talk, setTalk] = useState(''); // '' | recording | thinking | answering
  const [level, setLevel] = useState(0); // of the microphone, while recording
  const [notice, setNotice] = useState('');
  const editor = useRef(null);
  const reconnects = useRef(0);
  const assistant = useRef(null);
  const pausedAt = useRef(0);
  const answering = useRef(false);
  const studentLang = useRef(lang); // what they spoke last
  const refusing = useRef(false); // the recorded refusal is playing
  const answered = useRef(false); // got an answer since the timer last ran
  const resumeTimer = useRef(null);
  const handlers = useRef({});
  const usingAssistant = voice === 'on' && questions < MAX_DOUBTS;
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
    editor.current?.focus();
    if (!answered.current) return;
    // Nobody should hear an explanation and then have one second left.
    answered.current = false;
    const missing = Math.min(step.seconds, Math.max(FRESH_SECONDS, step.seconds / 2)) - (step.seconds - elapsed());
    if (missing > 0) {
      openedAt.current += missing * 1000;
      pausedTotal.current += missing * 1000;
    }
  };

  const pause = (limit, then = resume) => {
    if (phase !== 'open') return;
    if (!pausedAt.current) {
      pausedAt.current = performance.now();
      setPaused(true);
    }
    clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(then, limit);
  };

  const finish = (outcome) => {
    setPhase((now) => {
      if (now !== 'open') return now;
      const seconds = Math.round(elapsed() * 10) / 10;
      log.add(outcome === 'done' ? 'step_done' : 'step_missed', { step: step.id, seconds, code });
      return outcome;
    });
  };

  // The server decides whether the action was done, and keeps the time.
  const submit = (answer) => {
    if (answer.code !== undefined && answer.code !== lastTyped.current) {
      lastTyped.current = answer.code;
      log.add('typed', { step: step.id, code: answer.code });
    }
    const paused = pausedTotal.current + (pausedAt.current ? performance.now() - pausedAt.current : 0);
    pending.current = api.answer(step.id, { ...answer, pausedSeconds: Math.round(paused / 100) / 10 })
      .then((passed) => {
        setProblem('');
        if (answer.code === undefined) return passed;
        if (!passed) return passed; // still typing
        goodCode.current = answer.code;
        finish('done');
        return passed;
      })
      .catch((error) => { setProblem(`Could not reach the server: ${error.message}`); });
    return pending.current;
  };

  const select = (event) => {
    if (phase !== 'open' || pausedAt.current || busy.current) return;
    const place = wordAt(api.code, event.currentTarget, event);
    if (!place) return;
    chosen.current = place;
    setSelected(place);
    log.add('select', { step: step.id, ...place });
  };

  // The submitted place is the final answer, right or wrong.
  const submitPlace = (place, auto) => {
    busy.current = true;
    setChecking(true);
    return submit({ target: place.target }).then((passed) => {
      busy.current = false;
      setChecking(false);
      if (passed === undefined) return; // not reached: it can be submitted again
      log.add('pick', { step: step.id, ...place, passed, ...(auto && { auto: true }) });
      finish(passed ? 'done' : 'wrong');
    });
  };
  const canSubmit = phase === 'open' && step.kind === 'point' && !!selected && !paused && !checking;
  const submitSelected = () => {
    if (canSubmit && !busy.current) submitPlace(selected);
  };
  // Typing is also checked by itself; the button says so when it is not right yet.
  const submitCode = () => {
    editor.current?.focus();
    setNotice('');
    submit({ code: codeRef.current }).then((passed) => {
      if (passed === false) setNotice(hi ? 'अभी सही नहीं है। code बदलकर फिर Submit कीजिए।' : 'Not right yet. Change the code and submit again.');
    });
  };
  const onEnter = useRef(null);
  onEnter.current = submitSelected;
  useEffect(() => {
    // On a button, Enter presses that button.
    const press = (event) => { if (event.key === 'Enter' && !event.repeat && !event.target.closest?.('button, textarea')) onEnter.current(); };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  const repeat = () => {
    if (phase !== 'open' || checking || asked >= MAX_REPEATS) return;
    log.add('repeat', { step: step.id });
    setAsked(asked + 1);
    setPhase('speaking');
  };

  const subtitle = (who, text, timed) => {
    const fresh = lineDone.current;
    lineDone.current = false;
    setLine((old) => ({ id: !old || fresh || old.who !== who ? performance.now() : old.id, who, text, timed }));
  };

  const hi = lang === 'hi';
  // In both languages, so that a doubt in Hindi is answered with the words of our own Hinglish.
  const told = `${step.prompt.en} In Hinglish: ${step.prompt.hi}`;
  // The student loses no time when the helper fails.
  const noAnswer = () => {
    answered.current = true;
    assistant.current?.stopTalking();
    setLine(null);
    lineDone.current = true;
    setNotice(hi ? 'जवाब नहीं आया। फिर से पूछिए।' : 'No answer came. Please ask again.');
    resume();
  };
  const sendDoubt = () => {
    assistant.current?.sendQuestion();
    setTalk('thinking');
    pause(WAIT_MS, noAnswer);
  };
  const askDoubt = () => {
    if (phase !== 'open' || checking || !usingAssistant) return;
    if (refusing.current) stopSpeaking();
    answering.current = false;
    setNotice('');
    setLine(null);
    setLevel(0);
    lineDone.current = true;
    assistant.current.startQuestion(told);
    setTalk('recording');
    log.add('doubt_started', { step: step.id });
    pause(ASK_MS, sendDoubt);
  };

  // Read through a ref, so the voice session always sees the current step.
  handlers.current = {
    onLevel: setLevel,
    onHeard: (text) => {
      subtitle('student', text, true);
      studentLang.current = spokenLang(text);
    },
    onAnswering: () => {
      if (answering.current || phase !== 'open' || !pausedAt.current) return;
      answering.current = true;
      answered.current = true;
      setTalk('answering');
      setQuestions((n) => n + 1);
      log.add('question_answered', { step: step.id });
      pause(ANSWER_MS);
    },
    onQuiet: () => {
      if (refusing.current) return;
      if (!answering.current) return;
      answering.current = false;
      // The answer has been heard to its end; a timed line removes itself.
      setLine((old) => (old && !old.timed ? null : old));
      pause(AFTER_MS);
    },
    onSaying: (text) => subtitle('assistant', text, false),
    onBlocked: (text) => {
      log.add('answer_blocked', { step: step.id, text });
      lineDone.current = true;
      const refusal = REFUSAL[studentLang.current];
      subtitle('assistant', refusal, true);
      lineDone.current = true;
      // Said aloud in the same voice, with the timer still paused.
      refusing.current = true;
      setTalk('answering');
      answering.current = true;
      answered.current = true;
      pause(ANSWER_MS);
      speak(refusal, studentLang.current).then(() => {
        refusing.current = false;
        handlers.current.onQuiet();
      });
    },
    onTranscript: (who, text) => {
      log.add('voice', { step: step.id, who, text });
      lineDone.current = true;
    },
    // Never the code: the helper cannot give away what it does not know.
    context: () => ({ instruction: told, secondsPerStep: step.seconds }),
    onClosed: (reason) => {
      log.add('voice_closed', { step: step.id, reason });
      if (pausedAt.current && !refusing.current) noAnswer();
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
    const names = ['onLevel', 'onHeard', 'onAnswering', 'onQuiet', 'onTranscript', 'onSaying', 'onBlocked', 'context', 'onClosed'];
    const events = Object.fromEntries(names.map((name) => [name, (...args) => handlers.current[name](...args)]));
    // Each new token is for the next model, in case one is out of free allowance.
    const connect = () => connectAssistant(stream, api.voiceToken, events);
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

  // A slow network must not hold up the test for long.
  useEffect(() => {
    if (!connecting) return undefined;
    const timer = setTimeout(() => setVoice('off'), 15000);
    return () => clearTimeout(timer);
  }, [connecting]);

  // Leaving the step ends any doubt about it.
  useEffect(() => {
    if (phase === 'open') return;
    assistant.current?.stopTalking();
    if (refusing.current) stopSpeaking();
    setLine(null);
    setNotice('');
    lineDone.current = true;
    resume();
  }, [phase]);

  useEffect(() => {
    api.progress = { index, asked, questions, code: goodCode.current, results };
  }, [index, asked, questions, results]);

  // Say the instruction, then open the answer window.
  useEffect(() => {
    if (phase !== 'speaking') return undefined;
    let active = true;
    log.add('step_spoken', { step: step.id });
    setNoAudio(false);
    preload(step.prompt[lang], lang).then((url) => active && !url && setNoAudio(true));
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
        log.add('step_open', { step: step.id });
        setPhase('open');
      })
      .catch((error) => {
        if (!active) return;
        setProblem(`Could not start this step: ${error.message}`);
        setPhase('missed');
      });
    return () => { active = false; stopSpeaking(); };
  }, [phase, index, asked]);

  useEffect(() => {
    if (phase !== 'open') return undefined;
    const timer = setInterval(() => {
      if (pausedAt.current) return;
      const remaining = step.seconds - elapsed();
      setLeft(Math.max(0, Math.ceil(remaining)));
      if (remaining > 0) return;
      clearInterval(timer);
      // Send what is typed or chosen now, and let an answer already on its way arrive first.
      let last = pending.current;
      if (step.kind === 'edit') last = submit({ code: codeRef.current });
      else if (!busy.current) {
        const place = answerAtEnd(chosen.current, under.current && wordAt(api.code, under.current.box, under.current));
        last = place && submitPlace(place, true);
      }
      Promise.resolve(last).finally(() => finish('missed'));
    }, 200);
    return () => clearInterval(timer);
  }, [phase, index, asked]);

  // An edit is checked once typing has paused.
  useEffect(() => {
    if (phase !== 'open' || step.kind !== 'edit') return undefined;
    const timer = setTimeout(() => submit({ code }), 700);
    return () => clearTimeout(timer);
  }, [code, phase]);

  // One step never jumps into the next: first the result, then the next number, then the voice.
  useEffect(() => {
    if (phase === 'next') {
      if (!ready) return undefined;
      const timer = setTimeout(() => setPhase('speaking'), NEXT_MS);
      return () => clearTimeout(timer);
    }
    if (phase !== 'done' && phase !== 'missed' && phase !== 'wrong') return undefined;
    setResults((all) => all.map((result, i) => (i === index ? phase : result)));
    const timer = setTimeout(() => {
      if (index + 1 === steps.length) return onDone();
      // A missed or half-typed edit must not spoil the next step.
      codeRef.current = goodCode.current;
      setCode(goodCode.current);
      setIndex(index + 1);
      setAsked(0);
      setQuestions(0);
      chosen.current = null;
      setSelected(null);
      setNotice('');
      setPhase('next');
    }, RESULT_MS);
    return () => clearTimeout(timer);
  }, [phase, ready]);

  // Resting on a word answers nothing by itself; it is only looked at when the time is up.
  const rest = ({ target, clientX, clientY, currentTarget }) => { under.current = { target, clientX, clientY, box: currentTarget }; };

  const track = (event) => {
    if (performance.now() - lastMove.current < SAMPLE_MS) return;
    lastMove.current = performance.now();
    const box = event.currentTarget.getBoundingClientRect();
    const code = codeBox.current.contains(event.target) && codeBox.current.querySelector('.code');
    log.add('pointer', {
      x: Math.round(((event.clientX - box.left) / box.width) * 1000) / 1000,
      y: Math.round(((event.clientY - box.top) / box.height) * 1000) / 1000,
      ...(code && placeIn(code, event)),
    });
  };

  const editing = step.kind === 'edit';

  return (
    <div className="live-test" onPointerMove={track}>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        <StepDots index={index} results={results} />
        <TimerBall phase={phase} left={left} total={step.seconds} paused={paused} talk={talk} />
        <div className="flex items-center justify-end gap-3">
          <button type="button" onClick={repeat} disabled={phase !== 'open' || checking || asked >= MAX_REPEATS} className="min-h-11 rounded-xl border border-[#2554E8] px-4 font-bold text-[#2554E8] disabled:opacity-40">
            Hear it again ({MAX_REPEATS - asked})
          </button>
          {camera}
        </div>
      </div>
      <div ref={codeBox} className="code-box">
        {editing ? (
          <textarea
            value={code}
            spellCheck={false}
            autoFocus
            aria-label="Code editor"
            ref={editor}
            readOnly={paused || (phase !== 'open' && phase !== 'speaking')}
            onChange={(e) => {
              codeRef.current = e.target.value;
              setCode(e.target.value);
              setNotice('');
            }}
            onPaste={(e) => {
              e.preventDefault();
              log.add('paste_blocked', { length: e.clipboardData.getData('text').length });
            }}
            className="code"
          />
        ) : (
          <pre
            onClick={select}
            onPointerOver={rest}
            onPointerMove={rest}
            onPointerLeave={() => { under.current = null; }}
            className={`code select-none ${phase === 'open' ? 'cursor-pointer' : ''}`}>
            <CodeView code={api.code} selected={selected?.target} />
          </pre>
        )}
        {paused && <div className="doubt-cover" />}
        <StepMoment phase={phase} index={index} total={steps.length} lang={lang} />
      </div>
      <Subtitles
        line={line}
        share={line && !line.timed ? () => assistant.current?.spokenShare() ?? 1 : null}
        onEnd={() => setLine(null)}
      />
      {notice && <p role="alert" className="text-center text-sm font-bold text-[#D94618]">{notice}</p>}
      {noAudio && <p role="alert" className="text-lg font-bold">{step.prompt[lang]}</p>}
      {problem && <p role="alert" className="text-sm font-bold text-[#D94618]">{problem}</p>}
      {/* Keeps its height between steps, so nothing moves. */}
      <div className="action-row">
        {(phase === 'speaking' || phase === 'open') && (<>
          <ActionDemo key={index} kind={demoFor(step)} lang={lang} />
          <div className="flex flex-col items-center justify-center gap-2">
            {talk === 'recording' ? (
              <>
                <span className="level" role="img" aria-label={hi ? 'माइक सुन रहा है' : 'The microphone is hearing you'}>
                  {[0.15, 0.35, 0.55, 0.75, 0.95].map((mark, i) => <i key={mark} style={{ transform: `scaleY(${Math.max(0.15, Math.min(1, level * (1.5 - Math.abs(i - 2) * 0.3)))})` }} />)}
                </span>
                <button type="button" onClick={sendDoubt} className="ask-button is-recording">{hi ? 'भेजिए' : 'Send'} ➤</button>
                <span className="text-sm font-bold">{hi ? 'बोलिए, फिर भेजिए दबाइए' : 'Speak, then press Send'}</span>
              </>
            ) : talk === 'thinking' ? (
              <span role="status" className="font-bold text-[#2554E8]">{hi ? 'सोच रही हूँ…' : 'Thinking…'}</span>
            ) : (
              <button type="button" onClick={askDoubt} disabled={phase !== 'open' || checking || !usingAssistant} className="ask-button">
                🎤 {talk === 'answering' ? (hi ? 'रोककर फिर पूछिए' : 'Stop and ask again') : (hi ? 'सवाल पूछिए' : 'Ask a doubt')} ({MAX_DOUBTS - questions})
              </button>
            )}
          </div>
          {editing ? (
            <div className="flex flex-col items-center gap-2">
              {step.cue && <span className="cue">{step.cue}</span>}
              <button type="button" onClick={submitCode} disabled={phase !== 'open' || paused} className="submit-answer">
                {hi ? 'जवाब जमा करें' : 'Submit answer'}
              </button>
            </div>
          ) : (
            <button type="button" onClick={submitSelected} disabled={!canSubmit} className="submit-answer">
              {checking ? (hi ? 'जाँच रहे हैं…' : 'Checking…') : (hi ? 'जवाब जमा करें' : 'Submit answer')}
            </button>
          )}
        </>)}
      </div>
      <p className="text-center text-sm opacity-70">
        {connecting && (voice === 'again' ? 'Voice help dropped. Reconnecting…' : 'Connecting voice help…')}
        {usingAssistant && (hi ? 'सवाल पूछते समय टाइमर रुका रहता है।' : 'The timer is paused while you ask.')}
        {!usingAssistant && !connecting && `${voice === 'on' ? 'No doubts left for this question.' : 'Voice help is off.'} Use the button to hear it again.`}
      </p>
    </div>
  );
}
