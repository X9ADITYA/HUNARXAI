import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAdmin, clearSession, loadAdmin, loadSession, saveAdmin, saveSession } from './session';

const store = new Map<string, string>();
for (const name of ['localStorage', 'sessionStorage']) vi.stubGlobal(name, {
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
  it('keeps the admin beside a signed-in student', () => {
    saveSession({ token: token(2000), user });
    saveAdmin(token(2000));
    expect(loadAdmin(1_000_000)).toBe(token(2000));
    expect(loadSession(1_000_000)?.user).toEqual(user);
    expect(loadAdmin(3_000_000)).toBeNull();
    clearAdmin();
    expect(loadAdmin(0)).toBeNull();
  });
});
