// Talks to the backend for the peer teaching test.
import type { Lang } from '../test-lab/steps';
import type { Room, Session, Signal } from './logic';
import { firebaseReady } from '../auth/firebase';
import { loadSession } from '../auth/session';

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const JSON_TYPE = { 'Content-Type': 'application/json' };

export class PeerError extends Error {
  constructor(message: string, public status?: number) { super(message); }
}

async function send(path: string, init: RequestInit, timeoutMs = 20_000): Promise<any> {
  const reply = await fetch(BASE + path, {
    ...init,
    signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(init.signal ? [init.signal] : [])]),
  });
  if (!reply.ok) {
    const body = await reply.json().catch(() => null);
    throw new PeerError(body?.error?.message ?? `Request failed (${reply.status})`, reply.status);
  }
  return reply.json();
}

/** Development only: `?as=student-b` lets several students share one browser. */
export const actingAs = () =>
  (import.meta.env.DEV && new URLSearchParams(window.location.search).get('as')) || '';

const demoTokens = new Map<string, string>(); // kept in memory, so other tabs are not changed

export async function demoToken(userId: string): Promise<string> {
  const reply = await send('/api/auth/demo-login', { method: 'POST', headers: JSON_TYPE, body: JSON.stringify({ userId }) });
  if (reply.user.type !== 'student') throw new PeerError('This is not a student account.');
  demoTokens.set(userId, reply.token);
  return reply.token;
}

/** The token to use, or null when the student has to sign in first. */
export async function studentToken(): Promise<string | null> {
  const as = actingAs();
  if (as) return demoTokens.get(as) ?? demoToken(as);
  const session = loadSession();
  if (session) return session.user.type === 'student' ? session.token : null;
  return demoTokens.get('student-a') ?? (firebaseReady ? null : demoToken('student-a'));
}

export function peerApi(token: string) {
  const auth = { Authorization: `Bearer ${token}` };
  const post = (path: string, body: unknown, timeoutMs?: number, keepalive = false) =>
    send(path, { method: 'POST', headers: { ...auth, ...JSON_TYPE }, body: JSON.stringify(body), keepalive }, timeoutMs);
  const root = (id: string) => `/api/peer/sessions/${encodeURIComponent(id)}`;
  return {
    sessions: (): Promise<{ serverNow: string; sessions: Session[] }> => send('/api/peer/sessions', { headers: auth }),
    join: (id: string, lang: Lang): Promise<Session> => post(`${root(id)}/join`, { consent: true, lang }),
    openRoom: (track: string, pace: string, lang: Lang): Promise<Session> => post('/api/peer/rooms', { track, pace, consent: true, lang }),
    joinRoom: (code: string, lang: Lang): Promise<Session> => post('/api/peer/rooms/join', { code, consent: true, lang }),
    /** In a friends' room: go on to the next step, or end the test. */
    next: (id: string, phase: number, end: boolean): Promise<{ moved: boolean }> => post(`${root(id)}/next`, { phase, end }, 8000),
    trace: (id: string, phase: number, seq: number, file: Blob) =>
      send(`${root(id)}/trace/${phase}/${seq}`, { method: 'PUT', headers: { ...auth, 'Content-Type': 'application/gzip' }, body: file }),
    leave: (id: string): Promise<Session> => post(`${root(id)}/leave`, {}),
    room: (id: string, after: number): Promise<Room> => post(`${root(id)}/room`, { after }, 6000),
    signal: (id: string, kind: Signal['kind'], data: string, keepalive = false): Promise<{ id: number }> =>
      post(`${root(id)}/signals`, { kind, data }, 8000, keepalive),
    audio: (id: string, phase: number, seq: number, file: Blob) =>
      send(`${root(id)}/audio/${phase}/${seq}`, { method: 'PUT', headers: { ...auth, 'Content-Type': 'audio/webm' }, body: file }),
    // Longer time limit: a piece can be several hundred KB on a weak connection.
    video: (id: string, phase: number, seq: number, file: Blob, signal: AbortSignal) =>
      send(`${root(id)}/video/${phase}/${seq}`, { method: 'PUT', headers: { ...auth, 'Content-Type': 'video/webm' }, body: file, signal }, 120_000),
    report: (id: string): Promise<{ status: 'none' | 'processing' | 'ready' | 'failed'; report: any }> =>
      send(`${root(id)}/report`, { headers: auth }, 30_000),
  };
}
export type PeerApi = ReturnType<typeof peerApi>;
