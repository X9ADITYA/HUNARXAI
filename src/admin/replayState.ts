// Turns the log of a live code test into what was on screen at any moment. Needs no browser.
import type { Picture, Text } from '../test-lab/steps';

export type ReplayEvent = {
  t: number; type: string; step?: string; x?: number; y?: number; line?: number; col?: number;
  target?: string; passed?: boolean; auto?: boolean; code?: string; seconds?: number; text?: string; who?: string;
};
export type Replay = { code: string; steps: { id: string; kind: string; prompt: Text; visual?: Picture; heard?: string | null }[]; events: ReplayEvent[] };
/** `result` is null while the student has only selected it and not submitted. */
export type Mark = { start: number; end: number; result: 'right' | 'wrong' | null };

const LEFT_MS = 1500; // a pointer outside the code goes away after this

/** Tests taken before positions in the code were kept only know where the mouse was on the whole screen. */
export const isExact = ({ events }: Replay) => events.some((e) => (e.type === 'pointer' && e.line != null) || e.type === 'select' || e.type === 'pick');

export const totalMs = ({ events }: Replay) => events.at(-1)?.t ?? 0;

/** Where a "line" or "line:column" is in the code. With a column it is the word that begins there. */
export function rangeOf(code: string, target: string): [number, number] | null {
  const [line, column] = target.split(':').map(Number);
  const lines = code.split('\n');
  const text = lines[line - 1];
  if (text === undefined) return null;
  const start = lines.slice(0, line - 1).reduce((sum, l) => sum + l.length + 1, 0);
  if (column === undefined) return [start, start + text.length];
  const word = /^\w+/.exec(text.slice(column));
  return word && [start + column, start + column + word[0].length];
}

export function stateAt(replay: Replay, ms: number) {
  let index = -1;
  let accepted = replay.code; // the last edit the server took
  let typed: string | null = null;
  let outcome: 'done' | 'missed' | null = null;
  let chosen: ReplayEvent | null = null; // the latest selection, then the submitted answer
  let pointer: ReplayEvent | null = null;
  for (const e of replay.events) {
    if (e.t > ms) break;
    if (e.type === 'pointer') pointer = e;
    if (e.step === undefined) continue;
    const at = replay.steps.findIndex((s) => s.id === e.step);
    if (at > index) { index = at; typed = null; outcome = null; chosen = null; }
    if (at !== index) continue;
    if (e.type === 'typed') typed = e.code ?? null;
    if (e.type === 'select' || e.type === 'pick') chosen = e;
    if (e.type === 'step_done' || e.type === 'step_missed') {
      outcome = e.type === 'step_done' ? 'done' : 'missed';
      if (replay.steps[at].kind !== 'edit') continue;
      typed = e.code ?? typed;
      if (outcome === 'done') accepted = typed ?? accepted;
    }
  }
  const step = replay.steps[index] ?? null;
  const code = step?.kind === 'edit' ? typed ?? accepted : replay.code; // pointing is always done on the first code
  const range = chosen && rangeOf(code, chosen.target ?? '');
  const mark: Mark | null = range && {
    start: range[0], end: range[1], result: chosen?.type === 'select' ? null : chosen?.passed ? 'right' : 'wrong',
  };
  const gone = pointer && isExact(replay) && pointer.line == null && ms - pointer.t > LEFT_MS;
  return { index, step, code, mark, outcome, pointer: gone ? null : pointer };
}

const after = (seconds?: number) => (seconds ? ` for ${seconds} s` : '');
const NAMES: Record<string, (e: ReplayEvent, step: number) => string> = {
  step_spoken: (_, n) => `Step ${n} starts`,
  repeat: () => 'Heard the instruction again',
  pick: (e) => `${e.passed ? 'Right' : 'Wrong'} answer${e.auto ? ', sent when the time ended' : ' submitted'}`,
  step_done: (_, n) => `Step ${n} done`,
  step_missed: (_, n) => `Step ${n} not done`,
  doubt_started: () => 'Asked a doubt',
  question_answered: () => 'The doubt was answered',
  voice: (e) => `${e.who === 'student' ? 'Student' : 'Helper'} said: “${e.text ?? ''}”`,
  paste_blocked: () => 'Tried to paste',
  tab_hidden: (e) => `Left the tab${after(e.seconds)}`,
  looked_away: (e) => `Looked away from the screen${after(e.seconds)}`,
  no_face: (e) => `No face seen${after(e.seconds)}`,
  multiple_faces: (e) => `More than one face${after(e.seconds)}`,
};
const WARNINGS = ['looked_away', 'paste_blocked', 'tab_hidden', 'no_face', 'multiple_faces'];
const LOGGED_AFTER = ['looked_away', 'tab_hidden', 'no_face', 'multiple_faces']; // written when it was over

/** What is worth jumping to, in order. */
export function momentsOf({ events, steps }: Replay): { ms: number; text: string; warning: boolean }[] {
  const spoken = new Set<string | undefined>();
  return events.flatMap((e) => {
    if (!NAMES[e.type]) return [];
    if (e.type === 'step_spoken') { // spoken again after a repeat, which has its own line
      if (spoken.has(e.step)) return [];
      spoken.add(e.step);
    }
    const ms = LOGGED_AFTER.includes(e.type) ? Math.max(0, e.t - (e.seconds ?? 0) * 1000) : e.t;
    const warning = WARNINGS.includes(e.type) || (e.type === 'pick' && !e.passed);
    return [{ ms, warning, text: NAMES[e.type](e, steps.findIndex((s) => s.id === e.step) + 1) }];
  }).sort((a, b) => a.ms - b.ms);
}
