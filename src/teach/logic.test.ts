import { describe, expect, it } from 'vitest';
import { STEPS, highlightParts, lineAt, tail } from './logic';

describe('teach logic', () => {
  it('has the three fixed steps', () => {
    expect(STEPS.map((step) => step.n)).toEqual([1, 2, 3]);
  });

  it('cuts the code around a highlight, even when the code got shorter', () => {
    expect(highlightParts('abcdef', 2, 4)).toEqual(['ab', 'cd', 'ef']);
    expect(highlightParts('ab', 5, 9)).toEqual(['ab', '', '']);
  });

  it('finds the code line under the mouse', () => {
    expect(lineAt(12, 0, 12, 20, 3)).toBe(1);
    expect(lineAt(31, 0, 12, 20, 3)).toBe(1);
    expect(lineAt(32, 0, 12, 20, 3)).toBe(2);
    expect(lineAt(12, 40, 12, 20, 3)).toBe(3);
  });

  it('gives no line in the padding, below the code or without a line height', () => {
    expect(lineAt(5, 0, 12, 20, 3)).toBeUndefined();
    expect(lineAt(72, 0, 12, 20, 3)).toBeUndefined();
    expect(lineAt(30, 0, 12, NaN, 3)).toBeUndefined();
  });

  it('keeps the end of long output', () => {
    expect(tail('abcdef', 3)).toBe('def');
  });
});
