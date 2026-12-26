import { describe, expect, it, vi } from 'vitest';
import { apply, createBoard, pieces, type BoardState } from './board';
import type { Phase } from './logic';

const phase = (index: number, youTeach: boolean): Phase => ({
  index, kind: 'teach', round: 1, rounds: 1, startsAt: new Date(1000).toISOString(), endsAt: new Date(90_000).toISOString(), youTeach, ready: [],
});

describe('shared board', () => {
  it('cuts the code at highlights and shows the newest on top', () => {
    const marks = [{ slot: 0, area: 0, start: 2, end: 6 }, { slot: 1, area: 0, start: 4, end: 8 }];
    expect(pieces('0123456789', marks)).toEqual([
      { text: '01', slot: null }, { text: '23', slot: 0 }, { text: '45', slot: 1 }, { text: '67', slot: 1 }, { text: '89', slot: null },
    ]);
  });

  it('shows one student what the other does, and logs only the own part', () => {
    const saved = vi.fn();
    const a = createBoard({ now: () => 3000, send: (text) => b.receive(text), save: saved });
    const b = createBoard({ now: () => 3000, send: () => {}, save: () => { throw new Error('nothing to save'); } });
    a.begin(phase(1, true));
    a.mark(0, 4); // b is still in the step before
    b.begin(phase(1, false));
    a.move(0, 3.5, 2);
    expect(b.get()).toEqual({ marks: [{ slot: 0, area: 0, start: 0, end: 4 }], pointers: [{ slot: 0, area: 0, x: 3.5, y: 2 }] });
    a.begin(phase(3, false));
    b.begin(null);
    expect(b.get().marks).toEqual([]);
    expect(saved.mock.calls[0][1]).toEqual([['h', 2000, 0, 0, 4], ['p', 2000, 0, 3.5, 2]]);
  });

  it('clears only the own highlights and ignores nonsense', () => {
    let state: BoardState = { marks: [], pointers: [] };
    state = apply(apply(state, 0, ['h', 0, 1, 2]), 1, ['h', 0, 3, 4]);
    expect(apply(state, 0, ['x']).marks).toEqual([{ slot: 1, area: 0, start: 3, end: 4 }]);
    const board = createBoard({ now: () => 0, send: () => {}, save: () => {} });
    board.begin(phase(1, true));
    ['', '{}', '[1]', '[1,"p","a"]'].forEach(board.receive);
    expect(board.get()).toEqual({ marks: [], pointers: [] });
  });
});
