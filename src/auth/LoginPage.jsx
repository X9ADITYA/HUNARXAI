import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { explain, firebaseReady, signIn, signOutFirebase } from './firebase';
import { afterLogin, HOME } from './gate';
import { clearSession, loadSession } from './session';
import { SoftwareSymbol } from '../components/BrandMark';

const field = 'min-h-11 w-full rounded-xl border border-[#C9D5F5] bg-white px-3 text-[#1B2559]';
const primary = 'min-h-11 w-full rounded-xl bg-[#2554E8] px-5 font-bold text-white disabled:opacity-50';

export default function LoginPage() {
  const navigate = useNavigate();
  const [session, setSession] = useState(() => loadSession());
  const next = new URLSearchParams(window.location.search).get('next');
  const [accountType, setAccountType] = useState(next?.startsWith('/employer') ? 'employer' : 'student');
  const [create, setCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (method) => {
    setBusy(true);
    setError('');
    try {
      const result = await signIn(method, accountType);
      navigate(afterLogin(result.user.type, next), { replace: true });
    } catch (problem) {
      setError(explain(problem));
    } finally {
      setBusy(false);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    run({ kind: 'email', create, email: data.get('email'), password: data.get('password'), name: data.get('name') });
  };

  const leave = async () => {
    clearSession();
    setSession(null);
    await signOutFirebase().catch(() => {});
  };

  return (
    <main className="mx-auto max-w-sm space-y-4 px-4 py-10">
      <div className="flex items-center gap-3">
        <SoftwareSymbol className="h-11 w-11 shrink-0" />
        <div>
          <h1 className="font-display text-2xl font-extrabold">Sign in to HunarX</h1>
          <p className="text-sm font-semibold text-[#C84316]">Proof over pedigree</p>
        </div>
      </div>
      <p className="text-sm">Students take skill tests, earn badges and apply for jobs. Employers see proof of skill, not college names.</p>

      {session ? (
        <div className="space-y-3">
          <p>You are signed in as {session.user.type === 'student' ? `student ${session.user.candidateCode}` : session.user.type}.</p>
          <Link to={HOME[session.user.type]} className={`${primary} flex items-center justify-center`}>Continue</Link>
          <button type="button" onClick={leave} className="min-h-11 w-full text-sm underline">Sign out</button>
        </div>
      ) : !firebaseReady ? (
        <div className="space-y-3">
          <p role="status">Login is not set up yet: the Firebase settings are missing from the .env file.</p>
          <Link to="/student" className="underline">Continue as the demo student</Link>
        </div>
      ) : (
        <>
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-2 text-sm font-bold">I am a</legend>
            {[['student', 'Student'], ['employer', 'Employer']].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={accountType === value}
                onClick={() => setAccountType(value)}
                className={`min-h-11 rounded-xl border-2 font-bold ${accountType === value ? 'border-[#2554E8] bg-[#EBF1FF] text-[#2554E8]' : 'border-[#DDE5FA]'}`}
              >
                {label}
              </button>
            ))}
          </fieldset>
          <button type="button" disabled={busy} onClick={() => run({ kind: 'google' })} className={primary}>
            Continue with Google
          </button>
          <p className="text-center text-sm opacity-70">or with email</p>
          <form onSubmit={submit} className="space-y-3">
            {create && <input name="name" required placeholder="Your name" autoComplete="name" className={field} />}
            <input name="email" type="email" required placeholder="Email" autoComplete="email" className={field} />
            <input name="password" type="password" required minLength={6} placeholder="Password" autoComplete={create ? 'new-password' : 'current-password'} className={field} />
            <button type="submit" disabled={busy} className={primary}>{create ? 'Create account' : 'Sign in'}</button>
          </form>
          <button type="button" onClick={() => setCreate(!create)} className="min-h-11 w-full text-sm underline">
            {create ? 'I already have an account' : 'Create a new account'}
          </button>
          <p className="text-xs opacity-70">
            The account type is chosen the first time and cannot be changed. An employer does not see a student’s name until the student accepts an invite.
          </p>
        </>
      )}
      <p className="border-t border-[#DDE5FA] pt-3 text-center text-sm"><Link to="/admin" className="font-bold underline">Admin panel</Link></p>
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
    </main>
  );
}
