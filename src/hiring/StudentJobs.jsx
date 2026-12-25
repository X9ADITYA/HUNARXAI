import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DISCUSSION, jobFirst, nextStep, testLink } from '../tests/logic';
import StudentProfile from './StudentProfile';
import { Badge, RolePage, card, jobLine, primary, secondary, testName, useAction } from './common';

const STATE = { passed: 'Earned', checking: 'Being checked', not_passed: 'Not earned yet' };

export default function StudentJobs({ inApp }) {
  return (
    <RolePage role="student" demoUser="student-a" title="Jobs and badges" inApp={inApp}>
      {(call) => <Jobs call={call} />}
    </RolePage>
  );
}

function Jobs({ call }) {
  const wanted = useSearchParams()[0].get('job'); // the job a test was just taken for
  const [data, setData] = useState(null);
  const { busy, error, run } = useAction();
  const load = useCallback(() => run(async () => {
    const [mine, jobs, invites, { tests: catalog }] = await Promise.all([
      call('/api/hiring/badges'), call('/api/hiring/jobs'), call('/api/invites'), call('/api/hiring/tests'),
    ]);
    setData({ ...mine, jobs, invites, catalog });
  }), [call, run]);
  useEffect(() => { load(); }, [load]);

  const act = (path, body) => run(async () => { await call(path, body); await load(); });

  if (!data) return <p role="status">{error || 'Loading…'}</p>;
  return (
    <div className="space-y-4">
      <Link to="/student/tests" className={`${card} block font-bold text-[#2554E8] underline`}>See all tests and my scores</Link>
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
        <p className="mt-2 text-xs">Green is earned, yellow is being checked. Pass a test to earn one.</p>
      </section>
      <StudentProfile call={call} />
      {data.jobs.length === 0 && <p>No employer has an open job right now.</p>}
      {jobFirst(data.jobs, wanted).map((job) => (
        <JobCard key={job.id} job={job} data={data} busy={busy} marked={job.id === wanted}
          onApply={() => act(`/api/hiring/jobs/${job.id}/apply`, {})} />
      ))}
      <button type="button" disabled={busy} onClick={load} className="text-sm underline">Refresh</button>
    </div>
  );
}

/** A job is also the list of tests that lead to it. */
function JobCard({ job, data, busy, marked, onApply }) {
  const step = nextStep(job);
  const held = job.badges.filter((id) => job.states[id] === 'passed').length;
  return (
    <article className={`${card} space-y-3 ${marked ? 'ring-2 ring-[#2554E8]' : ''}`}>
      <div>
        <h2 className="font-extrabold">{job.title} · {job.company}{!job.open && ' (closed)'}</h2>
        <p className="text-sm">{jobLine(job)}</p>
        <p className="text-sm opacity-70">{job.description}</p>
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-bold">{held} of {job.badges.length} {job.badges.length === 1 ? 'badge' : 'badges'} earned</p>
        <div aria-hidden="true" className="h-2 overflow-hidden rounded bg-[#DDE5FA]">
          <div className="h-full bg-[#0EA874]" style={{ width: `${(100 * held) / job.badges.length}%` }} />
        </div>
        <ul className="space-y-1.5">
          {job.badges.map((id) => (
            <li key={id} className="flex flex-wrap items-center gap-2 text-sm">
              <Badge badge={data.badges.find((b) => b.id === id)} state={job.states[id]} />{STATE[job.states[id]]}
            </li>
          ))}
        </ul>
      </div>
      {step === 'take' && job.open && (
        <div className="space-y-3 rounded-xl bg-[#EBF1FF] p-3">
          <h3 className="text-sm font-extrabold">{job.toTake.length === 1 ? 'One test left for this job' : `${job.toTake.length} tests left for this job`}</h3>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {job.toTake.map((id) => <li key={id}>{id === DISCUSSION ? 'Group discussion with another student' : testName(data.catalog, id)}</li>)}
          </ol>
          <Link to={testLink(job.toTake[0], job.id)} className={`${primary} inline-flex items-center`}>Start next test</Link>
        </div>
      )}
      {step === 'checking' && job.open && <p className="text-sm font-bold">All tests are done. You can apply as soon as they are checked.</p>}
      {step === 'applied' && <p className="font-bold text-[#0B7A55]">Applied</p>}
      {step === 'apply' && <button type="button" disabled={busy} className={primary} onClick={onApply}>Apply</button>}
    </article>
  );
}
