import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSession, loadSession, saveSession } from './session';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => store.set(k, v),
  removeItem: (k: string) => store.delete(k),
});
const token = (exp: number) => `x.${btoa(JSON.stringify({ exp }))}.y`;
const user = { id: 'fb_1', type: 'student' as const, candidateCode: 'C-AB23' };

describe('session', () => {
  beforeEach(() => store.clear());
  it('keeps a live token', () => {
    saveSession({ token: token(2000), user });
    expect(loadSession(1_000_000)?.user).toEqual(user);
  });
  it('ignores an expired or cleared one', () => {
    saveSession({ token: token(2000), user });
    expect(loadSession(3_000_000)).toBeNull();
    clearSession();
    expect(loadSession(0)).toBeNull();
  });
});
