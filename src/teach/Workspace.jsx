// The lesson screen: camera, code, notes and terminal. Everything typed or highlighted is logged as events.
import { useCallback, useEffect, useRef, useState } from 'react';
import { card, field, primary, secondary, useAction } from '../hiring/common';
import { retry } from '../test-lab/api';
import { startRecording } from '../test-lab/recorder';
import { STEPS, highlightParts, lineAt, tail } from './logic';
import { createRunner } from './runner';

const MOST_AUDIO = 2_000_000; // bytes the server takes for one explanation
const MOST_WAIT = 8000; // milliseconds a step waits for the events to be saved
const CODE_FONT = 'block h-full w-full overflow-auto whitespace-pre p-3 font-mono text-sm leading-5';

/** Records the microphone alone. `stop` gives the sound once; later calls give the same. */
function recordVoice(stream) {
  const pieces = [];
  let recorder;
  try {
    recorder = new MediaRecorder(new MediaStream(stream.getAudioTracks()), { audioBitsPerSecond: 16_000 });
    recorder.ondataavailable = (event) => pieces.push(event.data);
    recorder.start(1000);
  } catch (error) {
    // Typing still works without sound.
    console.error('Voice not recorded:', error.message);
    return { stop: () => Promise.resolve(null) };
  }
  let stopped;
  return {
    stop: () => {
      stopped ??= new Promise((resolve) => {
        const give = () => {
          const whole = new Blob(pieces, { type: recorder.mimeType });
          resolve(whole.size ? whole.slice(0, MOST_AUDIO, whole.type) : null);
        };
        if (recorder.state === 'inactive') return give();
        recorder.onstop = give;
        recorder.stop();
      });
      return stopped;
    },
  };
}

const showSection = (element) => element?.scrollIntoView({ block: 'nearest' });

export default function Workspace({ api, session, topic, stream, onDone }) {
  const [index, setIndex] = useState(0);
  const [code, setCode] = useState(topic.starterCode);
  const [notes, setNotes] = useState('');
  const [output, setOutput] = useState('');
  const [running, setRunning] = useState(false);
  const [mark, setMark] = useState([0, 0]);
  const [doubt, setDoubt] = useState(null); // { heard, question, audio, audioType }
  const [asking, setAsking] = useState(false); // the question is being read aloud
  const [played, setPlayed] = useState(false);
  const [text, setText] = useState('');
  const [answering, setAnswering] = useState(false);
  const [answerAudio, setAnswerAudio] = useState(null);
  const [answered, setAnswered] = useState(false);
  const { busy, error, run } = useAction();
  const step = STEPS[index];

  const video = useRef(null);
  const behind = useRef(null);
  const editor = useRef(null);
  const started = useRef(0);
  const events = useRef([]);
  const sending = useRef(Promise.resolve());
  const camera = useRef(null);
  const voice = useRef(null);
  const reply = useRef(null);
  const runner = useRef(null);
  const lastPointer = useRef(0);
  const lastSelect = useRef('');
  const attempted = useRef(false); // an answer to this doubt was started
  const sound = useRef(null);
  const mounted = useRef(false);

  const log = useCallback((type, data) => {
    const t = Math.round(performance.now() - started.current);
    const last = events.current.at(-1);
    // Fast typing is one entry each half second, not one per key.
    if (last && last.type === type && (type === 'code' || type === 'notes') && t - last.t < 500) last.data = data;
    else events.current.push({ t, type, data });
  }, []);

  /** Sends what is waiting now (not what the mouse adds meanwhile). Gives false when a batch failed. */
  const flush = useCallback(() => {
    sending.current = sending.current.then(async () => {
      let left = events.current.length;
      while (left > 0) {
        const batch = events.current.splice(0, Math.min(left, 100));
        left -= batch.length;
        try {
          await api.events(session.id, batch);
        } catch (problem) {
          // Tried again with the next flush, unless the server will never take it.
          if (!/too large or not valid/.test(problem.message)) events.current.unshift(...batch);
          console.error('Events not saved:', problem.message);
          return false;
        }
      }
      return true;
    });
    return sending.current;
  }, [api, session.id]);

  /** The AI needs the events before it is called, but a bad connection must not hold up the step. */
  const saveEvents = useCallback(async () => {
    let timer;
    const tries = async () => { for (let n = 0; n < 3; n += 1) if (await flush()) return; };
    await Promise.race([tries(), new Promise((resolve) => { timer = setTimeout(resolve, MOST_WAIT); })]);
    clearTimeout(timer);
  }, [flush]);

  const stopSound = useCallback(() => {
    if (!sound.current) return;
    const { audio, url } = sound.current;
    sound.current = null;
    audio.pause();
    URL.revokeObjectURL(url);
    setAsking(false);
  }, []);

  /** Reads the question aloud. Without sound, or if the browser blocks it, the text and the button remain. */
  const playSound = async ({ audio: base64, audioType }) => {
    stopSound();
    if (!base64 || !mounted.current) return;
    let mine;
    const end = () => { if (sound.current === mine) stopSound(); };
    try {
      const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: audioType || 'audio/mpeg' }));
      mine = { audio: new Audio(url), url };
      sound.current = mine;
      mine.audio.onended = end;
      mine.audio.onerror = end;
      await mine.audio.play();
      if (sound.current !== mine) return;
      setAsking(true);
      setPlayed(true);
    } catch (problem) {
      console.error('Question not played:', problem.message);
      if (mine) end();
    }
  };

  useEffect(() => {
    mounted.current = true;
    started.current = performance.now();
    events.current = [];
    log('step', { n: 1, phase: 'teach' });
    log('code', { value: topic.starterCode });
    video.current.srcObject = stream;
    // Started a moment later: React's development check mounts twice, and two recorders would both send piece 0.
    const begin = setTimeout(() => {
      try {
        camera.current = startRecording(stream, (seq, piece) => retry(() => api.upload(session.id, seq, piece), 4, 2000));
      } catch (error) {
        console.error('Camera not recorded:', error.message);
      }
    }, 0);
    voice.current = recordVoice(stream);
    runner.current = createRunner(topic.language);
    const timer = setInterval(flush, 5000);
    const leaving = (event) => event.preventDefault();
    window.addEventListener('beforeunload', leaving);
    return () => {
      mounted.current = false;
      stopSound();
      clearTimeout(begin);
      clearInterval(timer);
      window.removeEventListener('beforeunload', leaving);
      runner.current.stop();
      camera.current?.stop();
      voice.current?.stop();
      reply.current?.stop();
    };
  }, [api, session.id, stream, topic, log, flush, stopSound]);

  const pointer = (event) => {
    if (performance.now() - lastPointer.current < 200) return;
    lastPointer.current = performance.now();
    const box = event.currentTarget.getBoundingClientRect();
    const area = event.target.closest('[data-area]')?.dataset.area ?? 'other';
    let line;
    if (area === 'code') {
      const element = editor.current;
      const style = getComputedStyle(element);
      const top = event.clientY - element.getBoundingClientRect().top - element.clientTop;
      line = lineAt(top, element.scrollTop, parseFloat(style.paddingTop), parseFloat(style.lineHeight), element.value.split('\n').length);
    }
    log('pointer', {
      x: +((event.clientX - box.left) / box.width).toFixed(3),
      y: +((event.clientY - box.top) / box.height).toFixed(3),
      area,
      ...(line && { line }),
    });
  };

  const select = (event) => {
    const { selectionStart: start, selectionEnd: end } = event.target;
    const range = `${start}-${end}`;
    if (range === lastSelect.current) return;
    lastSelect.current = range;
    if (start === end) return;
    setMark([start, end]);
    log('select', { start, end, text: code.slice(start, end).slice(0, 500) });
  };

  const runCode = async () => {
    setRunning(true);
    setOutput('Running…');
    const result = tail(await runner.current.run(code), 2500);
    setOutput(result);
    setRunning(false);
    log('run', { output: result });
  };

  const finishStep = () => run(async () => {
    const audio = await voice.current.stop();
    await saveEvents();
    const asked = await api.doubt(session.id, step.n, { audio, code, notes, output });
    attempted.current = false;
    setPlayed(false);
    setDoubt(asked);
    playSound(asked);
  });

  const startAnswer = () => {
    attempted.current = true;
    lastSelect.current = ''; // the same highlight counts again in the answer
    log('step', { n: step.n, phase: 'answer' });
  };

  const typeAnswer = (event) => {
    if (!attempted.current) startAnswer();
    setText(event.target.value);
  };

  const toggleAnswer = async () => {
    if (!answering) {
      stopSound();
      startAnswer();
      reply.current = recordVoice(stream);
      setAnswerAudio(null);
      setAnswering(true);
    } else {
      setAnswerAudio(await reply.current.stop());
      setAnswering(false);
    }
  };

  const next = () => run(async () => {
    stopSound();
    if (!answered) {
      let audio = answerAudio;
      if (answering) {
        audio = await reply.current.stop();
        setAnswerAudio(audio);
        setAnswering(false);
      }
      await saveEvents();
      await api.answer(session.id, step.n, { audio, text: text.trim() || null });
      setAnswered(true);
    }
    if (index === STEPS.length - 1) {
      const recorded = await camera.current?.stop();
      await saveEvents();
      await api.finish(session.id, recorded?.pieces ?? 0);
      onDone(session.id);
      return;
    }
    setIndex(index + 1);
    setDoubt(null);
    setText('');
    setAnswerAudio(null);
    setAnswered(false);
    lastSelect.current = '';
    log('step', { n: index + 2, phase: 'teach' });
    voice.current = recordVoice(stream);
  });

  const [before, marked, after] = highlightParts(code, ...mark);
  const last = index === STEPS.length - 1;
  return (
    <div className="space-y-2" onMouseMove={pointer}>
      <div className={`${card} !py-2`}>
        <h2 className="font-extrabold">{topic.title} · Step {step.n} of {STEPS.length}: {step.title}</h2>
        <p className="text-sm">{doubt ? 'Answer the doubt below. You can still point, highlight, type and run the code.' : `${step.hint} Your microphone is on.`}</p>
      </div>
      <div className={`grid gap-2 md:grid-cols-[260px_minmax(0,1fr)] ${doubt ? 'md:h-[max(360px,calc(100vh-330px))]' : 'md:h-[max(460px,calc(100vh-190px))]'}`}>
        <div className="flex min-h-0 flex-col gap-2">
          <video ref={video} autoPlay muted playsInline aria-label="Your camera" className="aspect-[4/3] w-full -scale-x-100 rounded-2xl bg-[#1B2559] object-cover" />
          <label data-area="notes" className="flex min-h-32 flex-1 flex-col text-sm font-bold">Notes
            <textarea value={notes} maxLength={4000} placeholder="Type your explanation here" className={`${field} flex-1 resize-none py-2 font-normal`}
              onChange={(e) => { setNotes(e.target.value); log('notes', { value: e.target.value.slice(0, 3500) }); }} />
          </label>
        </div>
        <div className="flex min-h-0 flex-col gap-2">
          <div data-area="code" className="relative min-h-52 flex-[3] overflow-hidden rounded-2xl border border-[#C9D5F5] bg-white text-[#1B2559]">
            <pre ref={behind} aria-hidden="true" className={`${CODE_FONT} pointer-events-none absolute inset-0 m-0 !overflow-hidden text-transparent`}>
              {before}<mark className="bg-[#FFE58A] text-transparent">{marked}</mark>{after}{'\n\n'}
            </pre>
            <textarea ref={editor} aria-label="Code" value={code} spellCheck={false} wrap="off" maxLength={4500} className={`${CODE_FONT} relative resize-none bg-transparent`}
              onSelect={select}
              onScroll={(e) => { behind.current.scrollTop = e.target.scrollTop; behind.current.scrollLeft = e.target.scrollLeft; }}
              onChange={(e) => { setCode(e.target.value); setMark([0, 0]); log('code', { value: e.target.value.slice(0, 3500) }); }} />
          </div>
          <div data-area="terminal" className="flex min-h-32 flex-[2] flex-col rounded-2xl bg-[#111936] p-3 text-white">
            <div className="flex items-center justify-between">
              <b className="text-sm">Terminal ({topic.language === 'python' ? 'Python' : 'JavaScript'})</b>
              <button type="button" className={primary} disabled={running} onClick={runCode}>{running ? 'Running…' : 'Run'}</button>
            </div>
            <pre role="log" className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap font-mono text-sm">{output}</pre>
          </div>
        </div>
      </div>
      {!doubt ? (
        <button type="button" className={primary} disabled={busy || running} onClick={finishStep}>{busy ? 'The AI is thinking…' : 'Finish step'}</button>
      ) : (
        <section aria-label="Doubt from the AI" ref={showSection} className={`${card} space-y-2 !py-3`}>
          {doubt.heard && <p className="truncate text-sm opacity-70" title={doubt.heard}>I heard: {doubt.heard}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 font-extrabold">{asking ? 'The AI is asking…' : 'AI asks:'} {doubt.question}</p>
            {doubt.audio && !asking && !answering && (
              <button type="button" className={secondary} disabled={busy} onClick={() => playSound(doubt)}>{played ? 'Hear again' : 'Play the question'}</button>
            )}
          </div>
          {answering && (
            <p role="status" className="flex items-center gap-2 text-sm font-bold text-[#D94618]">
              <span aria-hidden="true" className="h-3 w-3 animate-pulse rounded-full bg-[#D94618]" />Recording: talk, point, highlight and type
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={answering || answerAudio ? secondary : primary} disabled={busy || answered} onClick={toggleAnswer}>
              {answering ? 'Stop recording' : answerAudio ? 'Record again' : 'Record answer'}
            </button>
            {answerAudio && !answering && <span className="text-sm font-bold text-[#0B7A55]">Voice answer ready</span>}
            <textarea aria-label="Your answer" value={text} maxLength={2000} rows={1} disabled={busy || answered} placeholder="Or type your answer"
              onChange={typeAnswer} className={`${field} min-w-48 !w-auto flex-1 py-2`} />
            <button type="button" className={answering || answerAudio || text.trim() || answered ? primary : secondary} disabled={busy || (!answered && !answering && !answerAudio && !text.trim())} onClick={next}>
              {busy ? 'Saving…' : last ? 'Finish and see report' : 'Next step'}
            </button>
          </div>
        </section>
      )}
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
    </div>
  );
}
