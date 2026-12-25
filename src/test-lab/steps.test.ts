import { describe, expect, it } from 'vitest';
import { argumentsRemoved, asksToRepeat, buildSteps, heardPhrase, renamed, SHOWN_CODE } from './steps';

const good = SHOWN_CODE.replace('orders, city', 'orders, town').replace('== city', '== town');

describe('rename check', () => {
  it('rejects the unchanged code', () => expect(renamed(SHOWN_CODE, 'city', 'town')).toBe(false));
  it('accepts a rename that keeps the "city" key', () => expect(renamed(good, 'city', 'town')).toBe(true));
  it('rejects a rename of only the bracket', () => {
    expect(renamed(SHOWN_CODE.replace('orders, city', 'orders, town'), 'city', 'town')).toBe(false);
  });
});

describe('remove arguments check', () => {
  it('rejects the unchanged code', () => expect(argumentsRemoved(SHOWN_CODE)).toBe(false));
  it('accepts empty brackets', () => expect(argumentsRemoved(good.replace('orders, town', ' '))).toBe(true));
});

describe('speech', () => {
  it.each(['can you please repeat', 'ki repeat karo', 'दोबारा बोलिए', 'phir se'])('repeats for %s', (s) => {
    expect(asksToRepeat(s)).toBe(true);
  });
  it('ignores other talk', () => expect(asksToRepeat('okay done')).toBe(false));
  it('matches a spoken phrase loosely', () => {
    expect(heardPhrase('my voice clear', 'My voice is clear.')).toBe(true);
    expect(heardPhrase('hello', 'My voice is clear.')).toBe(false);
  });
});

describe('steps', () => {
  it('has two pointing and two editing actions', () => {
    expect(buildSteps(() => 0).map((s) => s.kind)).toEqual(['point', 'point', 'edit', 'edit']);
  });
});
