// Shared pieces of the hiring pages: calling the backend and picking who is acting.
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadSession } from '../auth/session';

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export async function request(token, path, body) {
  const reply = await fetch(BASE + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!reply.ok) {
    const failure = await reply.json().catch(() => null);
    throw new Error(failure?.error?.message ?? `Request failed (${reply.status})`);
  }
  return /^(video|audio)\//.test(reply.headers.get('content-type') ?? '') ? reply.blob() : reply.json();
}

export const card = 'rounded-2xl border border-[#DDE5FA] bg-white p-4 text-[#1B2559]';
export const primary = 'min-h-11 rounded-xl bg-[#2554E8] px-4 font-bold text-white disabled:opacity-40';
export const secondary = 'min-h-11 rounded-xl border border-[#2554E8] px-4 font-bold text-[#2554E8] disabled:opacity-40';
export const field = 'min-h-11 w-full rounded-xl border border-[#C9D5F5] bg-white px-3 text-[#1B2559]';

export const testName = (catalog, id) => catalog.find((t) => t.id === id)?.title.en ?? id;

/** Shows `children(call)` once someone of the right account type is signed in. */
export function RolePage({ role, demoUser, title, children }) {
  const [token, setToken] = useState(() => {
    const session = loadSession();
    return session?.user.type === role ? session.token : null;
  });
  const [error, setError] = useState('');
  const call = useCallback((path, body) => request(token, path, body), [token]);

  const useDemo = async () => {
    setError('');
    try {
      const reply = await request('', '/api/auth/demo-login', { userId: demoUser });
      setToken(reply.token);
    } catch (problem) {
      setError(problem.message);
    }
  };

  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold">{title}</h1>
        <div className="flex gap-4 text-sm font-bold underline">
          <Link to="/login">Account</Link>
          <Link to="/student">Home</Link>
        </div>
      </div>
      {token ? (
        children(call)
      ) : (
        <div className="space-y-3">
          <p>This page needs {role === 'employer' ? 'an' : 'a'} {role} account.</p>
          <Link to="/login" className={`${primary} inline-flex items-center`}>Sign in</Link>
          <button type="button" onClick={useDemo} className={`${secondary} ml-2`}>Use the demo {role} (local testing)</button>
          {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
        </div>
      )}
    </main>
  );
}

/** Runs an action and keeps its error where the page can show it. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = useCallback(async (work) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run };
}
