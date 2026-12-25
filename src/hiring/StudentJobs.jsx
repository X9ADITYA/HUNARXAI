import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RolePage, card, primary, secondary, testName, useAction } from './common';

const STATE = { passed: 'Passed', checking: 'Waiting for a reviewer', not_passed: 'Not passed yet' };

export default function StudentJobs() {
  return (
    <RolePage role="student" demoUser="student-a" title="Jobs and tests">
      {(call) => <Jobs call={call} />}
    </RolePage>
  );
}

function Jobs({ call }) {
  const [data, setData] = useState(null);
  const { busy, error, run } = useAction();
  const load = useCallback(() => run(async () => {
    const [catalog, jobs, invites] = await Promise.all([
      call('/api/hiring/tests'), call('/api/hiring/jobs'), call('/api/invites'),
    ]);
    setData({ tests: catalog.tests, jobs, invites });
  }), [call, run]);
  useEffect(() => { load(); }, [load]);

  const act = (path, body) => run(async () => { await call(path, body); await load(); });

  if (!data) return <p role="status">{error || 'Loading…'}</p>;
  return (
    <div className="space-y-4">
      <Link to="/student/peer" className={`${card} block font-bold text-[#2554E8] underline`}>Peer teaching test: teach another student live</Link>
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      {data.invites.map((invite) => (
        <div key={invite.id} className={card}>
          <p className="font-extrabold">Interview call: {invite.jobTitle} at {invite.company}</p>
          {invite.status === 'pending' ? (
            <div className="mt-2 space-y-2">
              <p className="text-sm">If you accept, this employer can see your name and email.</p>
              <button type="button" disabled={busy} className={primary} onClick={() => act(`/api/invites/${invite.id}/respond`, { decision: 'accept' })}>Accept</button>
              <button type="button" disabled={busy} className={`${secondary} ml-2`} onClick={() => act(`/api/invites/${invite.id}/respond`, { decision: 'decline' })}>Decline</button>
            </div>
          ) : <p className="text-sm">You answered: {invite.status}</p>}
        </div>
      ))}
      {data.jobs.length === 0 && <p>No employer has posted a job with tests yet.</p>}
      {data.jobs.map((job) => (
        <article key={job.id} className={card}>
          <h2 className="font-extrabold">{job.title} · {job.company}</h2>
          <p className="text-sm opacity-70">{job.description}</p>
          <ul className="my-3 space-y-2">
            {job.tests.map((id) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{testName(data.tests, id)} — <b>{STATE[job.states[id]]}</b></span>
                {job.states[id] === 'not_passed' && <Link to={`/student/live-test?test=${id}`} className="font-bold text-[#2554E8] underline">Take the test</Link>}
              </li>
            ))}
          </ul>
          {job.applied ? <p className="font-bold text-[#0B7A55]">Applied</p> : (
            <button type="button" disabled={busy || !job.canApply} className={primary} onClick={() => act(`/api/hiring/jobs/${job.id}/apply`, {})}>Apply</button>
          )}
        </article>
      ))}
      <button type="button" disabled={busy} onClick={load} className="text-sm underline">Refresh</button>
    </div>
  );
}
