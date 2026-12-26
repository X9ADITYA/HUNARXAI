// Talks to the backend for the live code test. Without Firebase settings it signs in
// as the demo student, so the test can be tried locally.
import type { Lang, Step } from './steps';
import type { LogEntry } from './recorder';
import { firebaseReady } from '../auth/firebase';
import { loadSession } from '../auth/session';

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export type Result = { id: string; prompt: Record<Lang, string>; passed: boolean; seconds: number | null; repeats: number };
export type Finished = { results: Result[]; recording: { bytes: number; missing: number | null } };
export type LiveApi = Awaited<ReturnType<typeof startLiveTest>>;

async function send(path: string, init: RequestInit): Promise<any> {
  const reply = await fetch(BASE + path, { signal: AbortSignal.timeout(20_000), ...init });
  if (!reply.ok) {
    const body = await reply.json().catch(() => null);
    throw new Error(body?.error?.message ?? `Request failed (${reply.status})`);
  }
  return reply.json();
}

/** Tries again on a weak connection. Every write is safe to repeat. */
export async function retry<T>(work: () => Promise<T>, tries = 3, waitMs = 1000): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (attempt >= tries) throw error;
      await new Promise((resolve) => setTimeout(resolve, waitMs * attempt));
    }
  }
}

export async function startLiveTest(lang: Lang, testId = 'python-1') {
  const json = { 'Content-Type': 'application/json' };
  const session = loadSession();
  if (session && session.user.type !== 'student') throw new Error('Sign in with a student account to take the test.');
  if (!session && firebaseReady) throw new Error('Sign in first, from “Sign in / out” on the student page.');
  const token = session?.token ?? (await send('/api/auth/demo-login', {
    method: 'POST', headers: json, body: JSON.stringify({ userId: 'student-a' }),
  })).token;
  const auth = { Authorization: `Bearer ${token}` };
  const post = (path: string, body?: unknown) =>
    send(path, { method: 'POST', headers: { ...auth, ...json }, body: body === undefined ? undefined : JSON.stringify(body) });

  const test: { id: string; code: string; steps: Step[] } = await post('/api/live-tests', { lang, consent: true, testId });
  const root = `/api/live-tests/${test.id}`;
  return {
    ...test,
    /** Where the student is. Kept here so a redrawn page goes on from the same step, never back to the first. */
    progress: { index: 0, asked: 0, questions: 0, code: test.code, results: test.steps.map(() => null as string | null), heard: {} as Record<string, string> },
    open: (stepId: string) => retry(() => post(`${root}/steps/${stepId}/open`), 2),
    answer: async (stepId: string, body: { target?: string; code?: string; pausedSeconds: number }): Promise<boolean> =>
      (await retry(() => post(`${root}/steps/${stepId}/answer`, body), 2, 500)).passed,
    speak: (stepId: string, wav: Blob): Promise<{ passed: boolean; heard: string }> =>
      retry(() => send(`${root}/steps/${stepId}/speak`, {
        method: 'POST', headers: { ...auth, 'Content-Type': 'audio/wav' }, body: wav, signal: AbortSignal.timeout(65_000),
      }), 3, 2000),
    events: (events: LogEntry[]) => retry(() => post(`${root}/events`, { events })),
    upload: (seq: number, piece: Blob) =>
      retry(() => send(`${root}/recording/${seq}`, {
        method: 'PUT', headers: { ...auth, 'Content-Type': 'application/octet-stream' }, body: piece,
      }), 4, 2000),
    finish: (chunks: number): Promise<Finished> => retry(() => post(`${root}/finish`, { chunks })),
    /** What was said in a short recording, for the microphone check. */
    hear: async (wav: Blob): Promise<string> =>
      (await send(`${root}/hear`, { method: 'POST', headers: { ...auth, 'Content-Type': 'audio/wav' }, body: wav })).text,
    voiceToken: (): Promise<{ token: string; model: string }> => post(`${root}/voice-token`),
  };
}
