// Plays the shared board again for reviewers: both students' pointers and highlights.
import { useEffect, useState } from 'react';
import { secondary, useAction } from '../hiring/common';
import Board from './SharedBoard';
import { clock } from './logic';
import { stateAt } from './replay';

const PHASES = { teach: 'Teaching', doubts: 'Doubts' };
const STEP_MS = 100;

export default function BoardReplay({ call, sessionId, code }) {
  const [parts, setParts] = useState(null);
  const { busy, error, run } = useAction();
  const load = () => run(async () => setParts((await call(`/api/peer/sessions/${sessionId}/board/${encodeURIComponent(code)}`)).parts));

  return (
    <section className="space-y-2 text-sm">
      <h3 className="text-base font-extrabold">Shared board</h3>
      {!parts && <button type="button" disabled={busy} onClick={load} className={secondary}>{busy ? 'Loading…' : 'Replay mouse and highlights'}</button>}
      {error && <p role="alert" className="font-bold text-[#D94618]">{error}</p>}
      {parts?.length === 0 && <p>No mouse moves or highlights were recorded.</p>}
      {parts?.length > 0 && <Player parts={parts} />}
    </section>
  );
}

function Player({ parts }) {
  const [chosen, setChosen] = useState(0);
  const [ms, setMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const part = parts[chosen];
  const ended = ms >= part.ms;

  useEffect(() => {
    if (!playing || ended) return undefined;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const passed = now - last;
      last = now;
      setMs((old) => Math.min(part.ms, old + passed));
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [playing, ended, part]);

  const choose = (e) => { setChosen(Number(e.target.value)); setMs(0); setPlaying(false); };
  const press = () => {
    if (ended) setMs(0);
    setPlaying(ended || !playing);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <label>Part{' '}
          <select value={chosen} onChange={choose} className="min-h-11 rounded-xl border border-[#C9D5F5] bg-white px-2">
            {parts.map((p, n) => <option key={p.phase} value={n}>Round {p.round} · {PHASES[p.kind] ?? p.kind} · {p.teacher} teaches</option>)}
          </select>
        </label>
        <button type="button" onClick={press} className={secondary}>{playing && !ended ? 'Pause' : 'Play'}</button>
        <input type="range" min={0} max={part.ms} step={STEP_MS} value={ms} onChange={(e) => setMs(Number(e.target.value))}
          aria-label="Time in this part" aria-valuetext={clock(ms)} className="min-w-40 flex-1" />
        <span className="font-mono">{clock(ms)} / {clock(part.ms)}</span>
      </div>
      <Board card={part.card} lang="en" {...stateAt(part, ms)} />
    </div>
  );
}
