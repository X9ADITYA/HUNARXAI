// Works out what the shared board showed at one moment of a recorded phase.
import { apply, type BoardState, type Mark, type Pointer } from './board';

export type BoardPart = { teacher: string; events: (string | number)[][] };

/** The teacher is slot 0, the partner 1. Events are [code, kind, ms, ...] in order of time. */
export function stateAt(part: BoardPart, ms: number): { marks: Mark[]; pointers: (Pointer & { name: string })[] } {
  let state: BoardState = { marks: [], pointers: [] };
  const names = [part.teacher, ''];
  for (const [code, kind, at, ...rest] of part.events) {
    if (Number(at) > ms) break;
    const slot = code === part.teacher ? 0 : 1;
    names[slot] = String(code);
    state = apply(state, slot, [String(kind), ...rest.map(Number)]);
  }
  return { marks: state.marks, pointers: [...state.pointers].sort((a, b) => a.slot - b.slot).map((p) => ({ ...p, name: names[p.slot] })) };
}
