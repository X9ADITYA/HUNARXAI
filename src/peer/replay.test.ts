import { expect, it } from 'vitest';
import { stateAt } from './replay';

const part = {
  teacher: 'C-A',
  events: [
    ['C-A', 'p', 100, 0, 1, 2], ['C-B', 'p', 150, 1, 5, 6], ['C-A', 'h', 200, 0, 4, 9],
    ['C-B', 'h', 250, 1, 0, 3], ['C-A', 'p', 300, 0, 3, 4], ['C-B', 'o', 400], ['C-A', 'x', 500],
  ],
};

it('shows nothing before the first event', () => {
  expect(stateAt(part, 99)).toEqual({ marks: [], pointers: [] });
});

it('keeps the last place of each pointer and all marks', () => {
  const { marks, pointers } = stateAt(part, 300);
  expect(marks).toEqual([{ slot: 0, area: 0, start: 4, end: 9 }, { slot: 1, area: 1, start: 0, end: 3 }]);
  expect(pointers).toEqual([{ slot: 0, name: 'C-A', area: 0, x: 3, y: 4 }, { slot: 1, name: 'C-B', area: 1, x: 5, y: 6 }]);
});

it('hides a pointer that left, and clears only its own marks', () => {
  const { marks, pointers } = stateAt(part, 500);
  expect(marks.map((m) => m.slot)).toEqual([1]);
  expect(pointers.map((p) => p.slot)).toEqual([0]);
});
