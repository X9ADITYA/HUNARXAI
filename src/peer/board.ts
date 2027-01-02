// The shared board: both mouse pointers and highlights, sent live and kept as a log for reviewers.
// On the wire and in the log an event is [kind, ...]: p area x y (pointer), o (pointer left), h area start end, x (cleared).
// Area 0 is the code, measured in characters and lines, so different window sizes agree. Area 1 is the text, 0 to 1.
import type { Phase } from './logic';

export type Mark = { slot: number; area: number; start: number; end: number };
export type Pointer = { slot: number; area: number; x: number; y: number };
export type BoardState = { marks: Mark[]; pointers: Pointer[] };
export type LogEvent = [string, ...number[]];

const SEND_MS = 40;
const LOG_MS = 100;
const FLUSH_EVENTS = 100;
const MAX_MARKS = 12; // of one student; the oldest goes first
const EMPTY: BoardState = { marks: [], pointers: [] };

export const isShared = (phase: Phase | null) => phase?.kind === 'teach' || phase?.kind === 'doubts';

/** One event of one student, added to what is on the board. Slot 0 teaches, slot 1 asks. */
export function apply(state: BoardState, slot: number, [kind, a, b, c]: LogEvent): BoardState {
  const others = state.pointers.filter((p) => p.slot !== slot);
  if (kind === 'p') return { ...state, pointers: [...others, { slot, area: a, x: b, y: c }] };
  if (kind === 'o') return { ...state, pointers: others };
  if (kind === 'x') return { ...state, marks: state.marks.filter((m) => m.slot !== slot) };
  if (kind !== 'h') return state;
  const mine = state.marks.filter((m) => m.slot === slot);
  const kept = mine.length >= MAX_MARKS ? state.marks.filter((m) => m !== mine[0]) : state.marks;
  return { ...state, marks: [...kept, { slot, area: a, start: b, end: c }] };
}

/** The text cut wherever a highlight starts or ends. */
export function pieces(text: string, marks: Mark[]): { text: string; slot: number | null }[] {
  const cuts = [...new Set([0, text.length, ...marks.flatMap((m) => [m.start, m.end])])].filter((n) => n >= 0 && n <= text.length).sort((x, y) => x - y);
  return cuts.slice(1).map((end, n) => ({
    text: text.slice(cuts[n], end),
    slot: marks.findLast((m) => m.start <= cuts[n] && m.end >= end)?.slot ?? null,
  }));
}

export function createBoard(o: {
  now: () => number;
  send: (text: string) => void;
  save: (phase: Phase, events: LogEvent[]) => void;
}) {
  let phase: Phase | null = null;
  let state = EMPTY;
  let log: LogEvent[] = [];
  let early: string[] = []; // the partner's page can be in the next step a moment before this one
  let sentAt = 0;
  let loggedAt = 0;
  let trailing: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const mySlot = () => (phase?.youTeach ? 0 : 1);
  const show = (next: BoardState) => { state = next; listeners.forEach((tell) => tell()); };

  function flush() {
    if (phase && log.length) o.save(phase, log);
    log = [];
  }

  function act(event: LogEvent, keep = true) {
    if (!phase) return;
    show(apply(state, mySlot(), event));
    o.send(JSON.stringify([phase.index, ...event]));
    if (!keep) return;
    const [kind, ...rest] = event;
    log.push([kind, Math.max(0, Math.round(o.now() - Date.parse(phase.startsAt))), ...rest]);
    if (log.length >= FLUSH_EVENTS) flush();
  }

  const board = {
    get: () => state,
    subscribe(tell: () => void) { listeners.add(tell); return () => { listeners.delete(tell); }; },
    /** Called with every reply of the server; a new step starts with a clean board. */
    begin(next: Phase | null) {
      const wanted = isShared(next) ? next : null;
      if (wanted?.index === phase?.index) return;
      clearTimeout(trailing);
      flush();
      phase = wanted;
      show(EMPTY);
      early.splice(0).forEach(board.receive);
    },
    move(area: number, x: number, y: number) {
      clearTimeout(trailing);
      const left = sentAt + SEND_MS - performance.now();
      if (left > 0) { trailing = setTimeout(() => board.move(area, x, y), left); return; }
      sentAt = performance.now();
      const keep = sentAt - loggedAt >= LOG_MS;
      if (keep) loggedAt = sentAt;
      const short = (n: number) => Math.round(n * 1000) / 1000;
      act(['p', area, short(x), short(y)], keep);
    },
    away() { clearTimeout(trailing); act(['o']); },
    mark(start: number, end: number) { if (end > start) act(['h', 0, start, end]); },
    clear() { act(['x']); },
    receive(text: string) {
      try {
        const [index, kind, ...rest] = JSON.parse(text);
        if (typeof kind !== 'string' || !rest.every(Number.isFinite)) return;
        if (index === phase?.index) show(apply(state, 1 - mySlot(), [kind, ...rest]));
        else if (index > (phase?.index ?? -1) && early.length < 200) early.push(text);
      } catch { /* not ours */ }
    },
    /** The partner's page is new or came back: show it this student's highlights again. */
    resend() {
      if (!phase) return;
      const index = phase.index;
      o.send(JSON.stringify([index, 'x']));
      state.marks.filter((m) => m.slot === mySlot()).forEach((m) => o.send(JSON.stringify([index, 'h', m.area, m.start, m.end])));
    },
    flush,
  };
  return board;
}
export type BoardControl = ReturnType<typeof createBoard>;

export async function gzip(value: unknown): Promise<Blob> {
  const packed = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Blob([await new Response(packed).arrayBuffer()], { type: 'application/gzip' });
}
