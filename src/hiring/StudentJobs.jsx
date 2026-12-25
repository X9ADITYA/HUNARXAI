import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import StudentProfile from './StudentProfile';
import { Badge, RolePage, card, jobLine, primary, secondary, useAction } from './common';

const STATE = { passed: 'Earned', checking: 'Waiting for a reviewer', not_passed: 'Not earned yet' };

export default function StudentJobs() {
  return (
    <RolePage role="student" demoUser="student-a" title="Jobs and badges">
      {(call) => <Jobs call={call} />}
    </RolePage>
  );
}

function Jobs({ call }) {
  const [data, setData] = useState(null);
  const { busy, error, run } = useAction();
  const load = useCallback(() => run(async () => {
    const [mine, jobs, invites] = await Promise.all([
      call('/api/hiring/badges'), call('/api/hiring/jobs'), call('/api/invites'),
    ]);
    setData({ ...mine, jobs, invites });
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
              <p className="text-sm">If you accept, this employer can see your name, email, phone, college and resume.</p>
              <button type="button" disabled={busy} className={primary} onClick={() => act(`/api/invites/${invite.id}/respond`, { decision: 'accept' })}>Accept</button>
              <button type="button" disabled={busy} className={`${secondary} ml-2`} onClick={() => act(`/api/invites/${invite.id}/respond`, { decision: 'decline' })}>Decline</button>
            </div>
          ) : <p className="text-sm">{invite.status === 'expired' ? 'This call expired before you answered.' : `You answered: ${invite.status}`}</p>}
        </div>
      ))}
      <section className={card}>
        <h2 className="mb-2 font-extrabold">My badges</h2>
        <div className="flex flex-wrap gap-2">
          {data.badges.map((badge) => <Badge key={badge.id} badge={badge} state={data.states[badge.id]} />)}
        </div>
        <p className="mt-2 text-xs">Green is earned, yellow is waiting for a reviewer. Pass a live test to earn one.</p>
      </section>
      <StudentProfile call={call} />
      {data.jobs.length === 0 && <p>No employer has an open job right now.</p>}
      {data.jobs.map((job) => (
        <article key={job.id} className={card}>
          <h2 className="font-extrabold">{job.title} · {job.company}{!job.open && ' (closed)'}</h2>
          <p className="text-sm">{jobLine(job)}</p>
          <p className="text-sm opacity-70">{job.description}</p>
          <ul className="my-3 space-y-2">
            {job.badges.map((id) => {
              const badge = data.badges.find((b) => b.id === id);
              return (
                <li key={id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="flex flex-wrap items-center gap-2"><Badge badge={badge} state={job.states[id]} />{STATE[job.states[id]]}</span>
                  {job.states[id] === 'not_passed' && badge?.kind === 'skill' && (
                    <Link to={`/student/live-test?test=${id}`} className="font-bold text-[#2554E8] underline">Take the test</Link>
                  )}
                </li>
              );
            })}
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
