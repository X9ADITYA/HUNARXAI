// Shared pieces of the hiring pages: calling the backend and picking who is acting.
import { useCallback, useState } from 'react';
import { Award } from 'lucide-react';
import { Link } from 'react-router-dom';
import { clearAdmin, loadAdmin, loadSession, saveAdmin } from '../auth/session';

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

/** A Blob is sent as it is, anything else as JSON. */
export async function request(token, path, body, method = body === undefined ? 'GET' : 'POST') {
  const file = body instanceof Blob;
  const reply = await fetch(BASE + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': file ? body.type : 'application/json' },
    body: body === undefined || file ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(/\/(analysis|doubt|answer)$/.test(path) ? 90_000 : 30_000),
  });
  if (!reply.ok) {
    const failure = await reply.json().catch(() => null);
    throw new Error(failure?.error?.message ?? `Request failed (${reply.status})`);
  }
  return reply.headers.get('content-type')?.includes('json') ? reply.json() : reply.blob();
}

export const card = 'rounded-2xl border border-[#DDE5FA] bg-white p-4 text-[#1B2559]';
export const jobCardGrid = {
  backgroundImage: 'linear-gradient(rgba(37, 84, 232, 0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(37, 84, 232, 0.045) 1px, transparent 1px)',
  backgroundSize: '24px 24px',
};
export const primary = 'min-h-11 rounded-xl bg-[#2554E8] px-4 font-bold text-white disabled:opacity-40';
export const secondary = 'min-h-11 rounded-xl border border-[#2554E8] px-4 font-bold text-[#2554E8] disabled:opacity-40';
export const field = 'min-h-11 w-full rounded-xl border border-[#C9D5F5] bg-white px-3 text-[#1B2559]';

export const testName = (catalog, id) => catalog.find((t) => t.id === id)?.title.en ?? id;
export const WORK_TYPES = { full_time: 'Full time', part_time: 'Part time', internship: 'Internship', contract: 'Contract' };
export const jobLine = (job) => [WORK_TYPES[job.workType], job.location, job.pay].filter(Boolean).join(' · ');

const BADGE_LOOK = {
  passed: 'border-[#0EA874] bg-[#E6F8F0] text-[#0B7A55]',
  checking: 'border-[#E0A100] bg-[#FFF7DF] text-[#7A5700]',
  not_passed: 'border-dashed border-[#A9B8DE] bg-white text-[#475586]',
};

export function Badge({ badge, state = 'passed' }) {
  return (
    <span title={badge?.about.en} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold ${BADGE_LOOK[state]}`}>
      <Award size={14} aria-hidden="true" />{badge?.title.en ?? 'Retired badge'}
    </span>
  );
}

/** Shows `children(call)` once someone of the right account type is signed in. `inApp`: the menu is beside it. */
export function RolePage({ role, demoUser, title, inApp, children }) {
  const Frame = inApp ? 'div' : 'main';
  const [token, setToken] = useState(() => {
    const session = loadSession();
    return session?.user.type === role ? session.token : role === 'reviewer' ? loadAdmin() : null;
  });
  const [error, setError] = useState('');
  const call = useCallback((...args) => request(token, ...args), [token]);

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
    <Frame className={`mx-auto space-y-4 ${inApp ? 'max-w-5xl pb-10' : 'max-w-3xl px-4 py-8'}`}>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold">{title}</h1>
        {!inApp && (
          <div className="flex gap-4 text-sm font-bold underline">
            {role === 'reviewer' && token
              ? <button type="button" onClick={() => { clearAdmin(); window.location.assign('/student'); }}>Close admin</button>
              : <Link to="/login">Account</Link>}
            <Link to="/student">Home</Link>
          </div>
        )}
      </div>
      {token ? (
        children(call)
      ) : role === 'reviewer' ? (
        <AdminCode onToken={(fresh) => { saveAdmin(fresh); setToken(fresh); }} />
      ) : (
        <div className="space-y-3">
          <p>This page needs {role === 'employer' ? 'an' : 'a'} {role} account.</p>
          <Link to="/login" className={`${primary} inline-flex items-center`}>Sign in</Link>
          <button type="button" onClick={useDemo} className={`${secondary} ml-2`}>Use the demo {role} (local testing)</button>
          {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
        </div>
      )}
    </Frame>
  );
}

function AdminCode({ onToken }) {
  const [code, setCode] = useState('');
  const { busy, error, run } = useAction();
  const open = (event) => {
    event.preventDefault();
    run(async () => onToken((await request('', '/api/auth/admin-code', { code })).token));
  };
  return (
    <form onSubmit={open} className={`${card} max-w-sm space-y-3`}>
      <label className="block text-sm font-bold">Admin code
        <input type="password" value={code} onChange={(e) => setCode(e.target.value)} required maxLength={100} autoFocus autoComplete="off" className={field} />
      </label>
      <button type="submit" disabled={busy} className={primary}>{busy ? 'Opening…' : 'Open the admin panel'}</button>
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      <p className="text-sm">Reviewers with an account can <Link to="/login" className="font-bold text-[#2554E8] underline">sign in</Link> instead.</p>
    </form>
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
