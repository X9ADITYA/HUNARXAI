// After a test that was taken for a job: what comes next for that job.
import { useEffect, useState } from 'react';
import { firebaseReady } from '../auth/firebase';
import { loadSession } from '../auth/session';
import { card, primary, request, testName } from '../hiring/common';
import { DISCUSSION, jobLink, nextStep, testLink } from './logic';

const POLL_MS = 5000;
const TRIES = 24; // about two minutes, as long as the check usually takes

async function studentToken() {
  const session = loadSession();
  if (session?.user.type === 'student') return session.token;
  if (session || firebaseReady) throw new Error('Sign in with a student account to see what comes next.');
  return (await request('', '/api/auth/demo-login', { userId: 'student-a' })).token;
}

export default function NextInJob({ jobId }) {
  const [found, setFound] = useState(null); // { job, catalog }
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let timer;
    let tries = 0;
    const look = async () => {
      try {
        const token = await studentToken();
        const [jobs, { tests }] = await Promise.all([request(token, '/api/hiring/jobs'), request(token, '/api/hiring/tests')]);
        if (!active) return;
        const job = jobs.find((j) => j.id === jobId);
        setFound({ job, catalog: tests });
        setError('');
        if (!job || nextStep(job) !== 'checking') return;
      } catch (problem) {
        if (!active) return;
        setError(problem.message);
      }
      if (++tries < TRIES) timer = setTimeout(look, POLL_MS);
    };
    look();
    return () => { active = false; clearTimeout(timer); };
  }, [jobId]);

  if (!found) return <p role="status" className="text-sm">{error || 'Looking up what comes next…'}</p>;
  const { job, catalog } = found;
  if (!job) return <p className="text-sm">This job is closed now.</p>;
  const step = nextStep(job);
  const [next] = job.toTake;
  const link = `${primary} inline-flex items-center`;
  return (
    <section aria-live="polite" className={`${card} space-y-2`}>
      <h3 className="font-extrabold">{job.title} · {job.company}</h3>
      {/* Plain links: the next test has to start as a fresh page. */}
      {step === 'take' && (
        <a href={testLink(next, jobId)} className={link}>
          Next: {next === DISCUSSION ? 'Group discussion' : testName(catalog, next)} ({job.toTake.length} left)
        </a>
      )}
      {step === 'apply' && <a href={jobLink(jobId)} className={link}>All tests done, apply now</a>}
      {step === 'applied' && <p>You have applied to this job.</p>}
      {step === 'checking' && (
        <p>Your last test is still being checked. You can apply when that ends. <a href={jobLink(jobId)} className="font-bold text-[#2554E8] underline">See the job</a></p>
      )}
    </section>
  );
}
