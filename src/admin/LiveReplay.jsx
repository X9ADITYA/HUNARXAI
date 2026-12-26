// A live code test played again: the video, the mouse, the answers and the typing on one timeline.
import OralPicture from '../test-lab/OralPicture';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MousePointer2 } from 'lucide-react';
import { secondary, useAction } from '../hiring/common';
import { clock } from '../peer/logic';
import { isExact, momentsOf, stateAt, totalMs } from './replayState';

const STEP_MS = 100;
const LINE = 1.6; // em
const VIDEO_WAIT_MS = 5000; // for a video that never says how long it is
const RESULT = { done: ['Done', 'text-[#0B7A55]'], missed: ['Not done', 'text-[#D94618]'] };
const MARK = { right: '#6EE7B7', wrong: '#FF9572' };
const timeText = (ms) => clock(Math.floor(ms / 1000) * 1000);

export default function LiveReplay({ id, hasRecording, call, base = '/api/admin/live-tests' }) {
  const [data, setData] = useState(null); // { replay, video: Blob | null, videoError }
  const { busy, error, run } = useAction();
  const load = () => run(async () => {
    const path = `${base}/${id}`;
    const [replay, video] = await Promise.allSettled([call(`${path}/replay`), hasRecording ? call(`${path}/recording`) : null]);
    if (replay.status === 'rejected') throw replay.reason;
    setData({ replay: replay.value, video: video.value ?? null, videoError: video.reason?.message ?? '' });
  });

  return (
    <section aria-label="Replay" className="space-y-2 text-sm">
      {data ? <Player {...data} /> : (
        <button type="button" disabled={busy} onClick={load} className={secondary}>
          {busy ? 'Loading…' : hasRecording ? 'Replay video, mouse and typing' : 'Replay mouse and typing'}
        </button>
      )}
      {error && <p role="alert" className="font-bold text-[#D94618]">{error}</p>}
    </section>
  );
}

function Player({ replay, video, videoError }) {
  const [ms, setMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [url, setUrl] = useState(null);
  const [videoMs, setVideoMs] = useState(0);
  const [waiting, setWaiting] = useState(Boolean(video)); // until the length of the video is known
  const [broken, setBroken] = useState(videoError);
  const film = useRef(null);
  const moments = useMemo(() => momentsOf(replay), [replay]);
  const exact = useMemo(() => isExact(replay), [replay]);
  const total = Math.max(totalMs(replay), videoMs);
  const ended = ms >= total;
  const state = stateAt(replay, ms);

  useEffect(() => {
    if (!video) return undefined;
    const made = URL.createObjectURL(video);
    setUrl(made);
    const timer = setTimeout(() => setWaiting(false), VIDEO_WAIT_MS);
    return () => { clearTimeout(timer); URL.revokeObjectURL(made); };
  }, [video]);

  // The video is the clock while it runs. Without one, or after its end, time simply goes on.
  useEffect(() => {
    if (!playing || ended) return undefined;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const passed = now - last;
      last = now;
      const shown = film.current;
      if (shown && !shown.paused && !shown.ended && !shown.error) setMs(shown.currentTime * 1000);
      else setMs((old) => Math.min(total, old + passed));
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [playing, ended, total]);

  useEffect(() => {
    if (ended && playing) { film.current?.pause(); setPlaying(false); }
  }, [ended, playing]);

  const start = (from) => {
    const shown = film.current;
    if (shown && (!videoMs || from < videoMs)) shown.play().catch((e) => console.warn('The video does not play:', e.message));
  };
  const goTo = (to) => {
    const next = Math.min(Math.max(0, to), total);
    if (film.current) film.current.currentTime = next / 1000;
    setMs(next);
    if (playing) start(next);
  };
  const press = () => {
    if (playing) { film.current?.pause(); setPlaying(false); return; }
    const from = ended ? 0 : ms;
    if (ended) goTo(0);
    setPlaying(true);
    start(from);
  };

  // Browser recordings do not say how long they are. Going to the end once makes the player find out.
  const known = ({ currentTarget: shown }) => {
    if (!Number.isFinite(shown.duration)) {
      shown.currentTime = 1e7;
      return;
    }
    if (videoMs) return;
    setVideoMs(shown.duration * 1000);
    shown.currentTime = 0;
    setWaiting(false);
  };
  const failed = () => { setBroken('This video cannot be played.'); setWaiting(false); };

  const oral = replay.steps[0]?.kind === 'oral';
  if (!replay.events.length && !video) return <p>{broken || 'Nothing was recorded in this test.'}</p>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={waiting} onClick={press} className={secondary}>{waiting ? 'Loading the video…' : playing ? 'Pause' : 'Play'}</button>
        <input type="range" min={0} max={Math.max(total, STEP_MS)} step={STEP_MS} value={ms} disabled={waiting} onChange={(e) => goTo(Number(e.target.value))}
          aria-label="Time in this test" aria-valuetext={timeText(ms)} className="min-w-40 flex-1" />
        <span className="font-mono">{timeText(ms)} / {timeText(total)}</span>
      </div>
      <div className={`grid items-start gap-3 ${url && !broken ? 'lg:grid-cols-[3fr_1fr]' : ''}`}>
        <div className="min-w-0 space-y-2">
          <p className="min-h-10">
            {state.step ? <><b>Step {state.index + 1} of {replay.steps.length}:</b> {state.step.prompt.en}</> : 'Before the first step.'}
            {state.outcome && <b className={RESULT[state.outcome][1]}> {RESULT[state.outcome][0]}</b>}
          </p>
          {oral ? (
            <div className="space-y-2 rounded-xl bg-[#0D1429] p-3 text-white">
              <OralPicture picture={(state.step ?? replay.steps[0]).visual} />
              {state.step && <p><b>Answer:</b> {state.step.heard ? `“${state.step.heard}”` : 'Nothing was heard.'}</p>}
            </div>
          ) : <Board state={state} exact={exact} />}
        </div>
        {url && !broken && (
          <video ref={film} src={url} playsInline preload="auto" onLoadedMetadata={known} onDurationChange={known} onError={failed}
            aria-label="Recording of the test" className="w-full max-w-sm rounded-xl bg-black" />
        )}
      </div>
      {broken && <p role="alert" className="font-bold text-[#D94618]">No video: {broken}</p>}
      {!exact && !oral && <p className="opacity-70">This test is older: the exact place in the code was not recorded, so the mouse shows only roughly where it was on the screen.</p>}
      {moments.length > 0 && (
        <details open>
          <summary className="cursor-pointer font-bold">What happened ({moments.length})</summary>
          <ol className="max-h-56 overflow-y-auto">
            {moments.map((moment, n) => (
              <li key={n}>
                <button type="button" disabled={waiting} onClick={() => goTo(moment.ms)} className="flex min-h-9 w-full gap-3 rounded px-1 text-left hover:bg-[#EBF1FF]">
                  <span className="font-mono text-[#2554E8]">{timeText(moment.ms)}</span>
                  <span className={moment.warning ? 'font-bold text-[#D94618]' : ''}>{moment.text}</span>
                </button>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

/** The code as the student saw it. A selection is blue; the submitted answer is green when right and red when wrong. */
function Board({ state: { code, mark, pointer }, exact }) {
  const arrow = <MousePointer2 className="h-5 w-5" fill="#FFD54A" stroke="#1B2559" />;
  return (
    <div className="relative overflow-hidden rounded-xl bg-[#0D1429] text-[#E8EDFF]">
      <div tabIndex={0} role="group" aria-label="Code on the student’s screen" className="overflow-auto p-3 font-mono text-sm" style={{ lineHeight: LINE, fontVariantLigatures: 'none' }}>
        <pre className="relative m-0 w-max min-w-full pb-6 font-mono">
          <code>
            {mark ? (
              <>
                {code.slice(0, mark.start)}
                <span style={mark.result ? { background: MARK[mark.result], color: '#0D1429' } : { background: '#2554E8' }}>{code.slice(mark.start, mark.end)}</span>
                {code.slice(mark.end)}
              </>
            ) : code}
          </code>
          {pointer?.line != null && pointer.col != null && (
            <span aria-hidden="true" className="pointer-events-none absolute z-10" style={{ left: `${pointer.col}ch`, top: `${pointer.line * LINE}em` }}>{arrow}</span>
          )}
        </pre>
      </div>
      {!exact && pointer && (
        <span aria-hidden="true" className="pointer-events-none absolute z-10" style={{ left: `${pointer.x * 100}%`, top: `${pointer.y * 100}%` }}>{arrow}</span>
      )}
    </div>
  );
}
