import { describe, expect, it } from 'vitest';
import { isExact, momentsOf, rangeOf, stateAt, totalMs, type Replay, type ReplayEvent } from './replayState';

const prompt = { en: 'Do it.', hi: 'कीजिए।' };
const steps = [{ id: 'a', kind: 'point', prompt }, { id: 'b', kind: 'edit', prompt }, { id: 'c', kind: 'edit', prompt }];
const make = (events: ReplayEvent[]): Replay => ({ code: 'def f(x):\n    return x', steps, events });
const test = make([
  { t: 100, type: 'step_spoken', step: 'a' },
  { t: 200, type: 'pointer', x: 0.5, y: 0.5, line: 0.5, col: 6 },
  { t: 220, type: 'select', step: 'a', target: '1:4' },
  { t: 250, type: 'select', step: 'a', target: '1:6' },
  { t: 300, type: 'pick', step: 'a', target: '1:6', passed: false },
  { t: 310, type: 'step_missed', step: 'a', code: 'ignored' },
  { t: 1000, type: 'step_spoken', step: 'b' },
  { t: 1100, type: 'pointer', x: 0.1, y: 0.9 },
  { t: 1200, type: 'typed', step: 'b', code: 'one' },
  { t: 1300, type: 'step_done', step: 'b', code: 'two' },
  { t: 2000, type: 'step_spoken', step: 'c' },
  { t: 2100, type: 'step_spoken', step: 'c' },
  { t: 9000, type: 'tab_hidden', seconds: 5 },
]);

describe('replay of a live test', () => {
  it('finds a word or line in the code', () => {
    expect(rangeOf(test.code, '1:6')).toEqual([6, 7]);
    expect(rangeOf(test.code, '2')).toEqual([10, 22]);
    expect(rangeOf(test.code, '9')).toBeNull();
    expect(rangeOf(test.code, 'x')).toBeNull();
  });

  it('shows the latest selection, and then the submitted answer', () => {
    expect(stateAt(test, 230).mark).toEqual({ start: 4, end: 5, result: null });
    expect(stateAt(test, 260).mark).toEqual({ start: 6, end: 7, result: null });
    expect(stateAt(test, 305)).toMatchObject({ index: 0, outcome: null, mark: { start: 6, end: 7, result: 'wrong' } });
  });

  it('shows the typing and result of the step at that moment', () => {
    expect(stateAt(test, 0)).toMatchObject({ step: null, code: test.code, pointer: null });
    expect(stateAt(test, 400)).toMatchObject({ outcome: 'missed', code: test.code });
    expect(stateAt(test, 1050)).toMatchObject({ index: 1, mark: null, outcome: null, code: test.code });
    expect(stateAt(test, 1250).code).toBe('one');
    expect(stateAt(test, 2050)).toMatchObject({ index: 2, code: 'two', outcome: null });
  });

  it('keeps a still pointer, and drops one that left the code', () => {
    expect(stateAt(test, 1000).pointer?.col).toBe(6);
    expect(stateAt(test, 1200).pointer).not.toBeNull();
    expect(stateAt(test, 3000).pointer).toBeNull();
    const old = make([{ t: 0, type: 'pointer', x: 0.2, y: 0.3 }]);
    expect(isExact(old)).toBe(false);
    expect(stateAt(old, 60_000).pointer).toMatchObject({ x: 0.2, y: 0.3 });
  });

  it('lists the moments worth seeing in order', () => {
    expect(momentsOf(test).map((m) => `${m.ms} ${m.text}`)).toEqual([
      '100 Step 1 starts', '300 Wrong answer submitted', '310 Step 1 not done', '1000 Step 2 starts', '1300 Step 2 done', '2000 Step 3 starts', '4000 Left the tab for 5 s',
    ]);
    expect(totalMs(test)).toBe(9000);
    expect(totalMs(make([]))).toBe(0);
  });
});
