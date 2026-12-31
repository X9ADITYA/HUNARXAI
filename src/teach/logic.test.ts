import { describe, expect, it } from 'vitest';
import { STEPS, highlightParts, tail } from './logic';

describe('teach logic', () => {
  it('has the three fixed steps', () => {
    expect(STEPS.map((step) => step.n)).toEqual([1, 2, 3]);
  });

  it('cuts the code around a highlight, even when the code got shorter', () => {
    expect(highlightParts('abcdef', 2, 4)).toEqual(['ab', 'cd', 'ef']);
    expect(highlightParts('ab', 5, 9)).toEqual(['ab', '', '']);
  });

  it('keeps the end of long output', () => {
    expect(tail('abcdef', 3)).toBe('def');
  });
});
