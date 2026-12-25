import { expect, it } from 'vitest';
import { createTurnCheck, turnOf } from './face';

const run = (turns: (number | null)[]) => {
  const check = createTurnCheck();
  return turns.map((turn) => check(turn).passed).filter(Boolean);
};
const ahead = [2, 1, 2, 3, 2];

it('reads the turn from the nose position', () => {
  const face = (nose: number) => Object.assign([], { 1: { x: nose }, 234: { x: 0.4 }, 454: { x: 0.6 } }) as { x: number }[];
  expect(turnOf(face(0.5))).toBeCloseTo(0);
  expect(turnOf(face(0.54))).toBeCloseTo(20);
});

it('passes a gentle turn each way', () => {
  expect(run([...ahead, 10, 18, 5, -8, -16])).toEqual(['face', 'left', 'right']);
});

it('works when the camera mirrors its picture or sits to one side', () => {
  expect(run([...ahead, -18, 0, 20])).toEqual(['face', 'left', 'right']);
  expect(run([20, 21, 20, 19, 20, 36, 20, 4])).toEqual(['face', 'left', 'right']);
});

it('needs both sides, and survives losing the face', () => {
  expect(run([...ahead, 20, null, null, 25, 3, 20])).toEqual(['face', 'left']);
  expect(run([...ahead, 3, 5, -4])).toEqual(['face']);
});
