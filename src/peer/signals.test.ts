import { describe, expect, it } from 'vitest';
import type { Signal } from './logic';
import { decide, shouldGreetAgain } from './signals';

const list = (...items: [Signal['kind'], object | string][]): Signal[] =>
  items.map(([kind, data], n) => ({ id: n + 1, kind, data: typeof data === 'string' ? data : JSON.stringify(data) }));
const offerer = { offerer: true, helloId: 'mine', offerId: 'o2' };
const answerer = { offerer: false, helloId: 'h2', offerId: '' };

describe('the offerer', () => {
  it('answers the newest hello with an offer', () => {
    expect(decide(list(['hello', { id: 'h1' }], ['answer', { id: 'o2', sdp: 'x' }], ['hello', { id: 'h2' }]), offerer)).toEqual({ act: 'offer', to: 'h2' });
  });
  it('accepts only the answer to its latest offer', () => {
    expect(decide(list(['answer', { id: 'o1', sdp: 'old' }]), offerer)).toBeNull();
    expect(decide(list(['answer', { id: 'o1', sdp: 'old' }], ['answer', { id: 'o2', sdp: 'new' }]), offerer)).toEqual({ act: 'accept', sdp: 'new' });
  });
});

describe('the other side', () => {
  it('ignores offers made to it before a reload', () => {
    expect(decide(list(['offer', { id: 'o1', to: 'h1', sdp: 'old' }]), answerer)).toBeNull();
    expect(decide(list(['offer', { id: 'o1', to: 'h1', sdp: 'old' }], ['offer', { id: 'o2', to: 'h2', sdp: 'new' }]), answerer)).toEqual({ act: 'answer', id: 'o2', sdp: 'new' });
  });
  it('does not make offers', () => {
    expect(decide(list(['hello', { id: 'h9' }]), answerer)).toBeNull();
  });
  it('says hello again when the call does not come up', () => {
    const base = { offerer: false, state: 'connecting', sinceMs: 16_000, tries: 0, partnerOnline: true };
    expect(shouldGreetAgain(base)).toBe(true);
    expect(shouldGreetAgain({ ...base, tries: 1 })).toBe(false);
    expect(shouldGreetAgain({ ...base, offerer: true })).toBe(false);
    expect(shouldGreetAgain({ ...base, state: 'connected' })).toBe(false);
    expect(shouldGreetAgain({ ...base, partnerOnline: false })).toBe(false);
    expect(shouldGreetAgain({ ...base, state: 'failed', sinceMs: 5000 })).toBe(true);
  });
});

it('notices that the partner left, unless they came back', () => {
  expect(decide(list(['hello', { id: 'h1' }], ['bye', '{}']), offerer)).toEqual({ act: 'left' });
  expect(decide(list(['bye', '{}'], ['hello', { id: 'h1' }]), offerer)).toEqual({ act: 'offer', to: 'h1' });
});

it('survives messages it cannot read', () => {
  expect(decide(list(['hello', 'not json'], ['answer', 'null']), offerer)).toBeNull();
});
