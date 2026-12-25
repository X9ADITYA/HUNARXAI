// Talks to the backend for the live code test. Signs in as the demo student until
// Firebase login replaces it.
import type { Lang, Step } from './steps';
import type { LogEntry } from './recorder';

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

export async function startLiveTest(lang: Lang) {
  const json = { 'Content-Type': 'application/json' };
  const { token } = await send('/api/auth/demo-login', {
    method: 'POST', headers: json, body: JSON.stringify({ userId: 'student-a' }),
  });
  const auth = { Authorization: `Bearer ${token}` };
  const post = (path: string, body?: unknown) =>
    send(path, { method: 'POST', headers: { ...auth, ...json }, body: body === undefined ? undefined : JSON.stringify(body) });

  const test: { id: string; code: string; steps: Step[] } = await post('/api/live-tests', { lang, consent: true });
  const root = `/api/live-tests/${test.id}`;
  return {
    ...test,
    open: (stepId: string) => retry(() => post(`${root}/steps/${stepId}/open`), 2),
    answer: async (stepId: string, body: { target?: string; code?: string; pausedSeconds: number }): Promise<boolean> =>
      (await retry(() => post(`${root}/steps/${stepId}/answer`, body), 2, 500)).passed,
    events: (events: LogEntry[]) => retry(() => post(`${root}/events`, { events })),
    upload: (seq: number, piece: Blob) =>
      retry(() => send(`${root}/recording/${seq}`, {
        method: 'PUT', headers: { ...auth, 'Content-Type': 'application/octet-stream' }, body: piece,
      }), 4, 2000),
    finish: (chunks: number): Promise<Finished> => retry(() => post(`${root}/finish`, { chunks })),
    voiceToken: (): Promise<{ token: string; model: string }> => post(`${root}/voice-token`),
  };
}
