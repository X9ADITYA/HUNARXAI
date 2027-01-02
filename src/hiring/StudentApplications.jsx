// Every job the student applied to, and what the employer answered.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { applicationState } from '../tests/logic';
import { RolePage, card, jobCardGrid, jobLine, primary, secondary, useAction } from './common';

const STATE = {
  applied: 'Applied. The employer can see your code and results.',
  pending: 'The employer wants to interview you.',
  accepted: 'You accepted the interview call. The employer has your contact details.',
  declined: 'You declined the interview call.',
  expired: 'The interview call ended before you answered.',
};

export default function StudentApplications({ inApp }) {
  return (
    <RolePage role="student" demoUser="student-a" title="Applications" inApp={inApp}>
      {(call) => <Applications call={call} />}
    </RolePage>
  );
}

function Applications({ call }) {
  const [data, setData] = useState(null);
  const { busy, error, run } = useAction();
  const load = useCallback(async () => {
    const [jobs, invites] = await Promise.all([call('/api/hiring/jobs'), call('/api/invites')]);
    setData({ jobs: jobs.filter((job) => job.applied), invites });
  }, [call]);
  useEffect(() => { run(load); }, [load, run]);
  const answer = (id, decision) => run(async () => { await call(`/api/invites/${id}/respond`, { decision }); await load(); });

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      {!data && !error && <p role="status">Loading…</p>}
      {data?.jobs.length === 0 && (
        <div className={`${card} space-y-3`}>
          <p>You have not applied to a job yet. Earn the badges a job asks for, then apply.</p>
          <Link to="/student/jobs" className={`${primary} inline-flex items-center`}>See open jobs</Link>
        </div>
      )}
      {data?.jobs.map((job) => {
        const { state, invite } = applicationState(job, data.invites);
        return (
          <article
            key={job.id}
            style={jobCardGrid}
            className={`${card} space-y-2 ${state === 'pending' ? 'ring-2 ring-[#2554E8]' : ''}`}
          >
            <h2 className="font-extrabold">{job.title} · {job.company}{!job.open && ' (closed)'}</h2>
            <p className="text-sm">{jobLine(job)}</p>
            <p className="font-bold text-[#0B7A55]">{STATE[state] ?? state}</p>
            {state === 'pending' && (
              <>
                <p className="text-sm">If you accept, this employer can see your name, email, phone, college and resume. <Link to="/student/profile" className="font-bold text-[#2554E8] underline">Check them first</Link></p>
                <button type="button" disabled={busy} className={primary} onClick={() => answer(invite.id, 'accept')}>Accept</button>
                <button type="button" disabled={busy} className={`${secondary} ml-2`} onClick={() => answer(invite.id, 'decline')}>Decline</button>
              </>
            )}
          </article>
        );
      })}
      <button type="button" disabled={busy} onClick={() => run(load)} className="min-h-11 text-sm underline">Refresh</button>
    </div>
  );
}
