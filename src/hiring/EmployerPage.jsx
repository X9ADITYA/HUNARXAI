import { useCallback, useEffect, useState } from 'react';
import Candidates from './Candidates';
import Notifications from './Notifications';
import { Badge, RolePage, WORK_TYPES, card, field, jobCardGrid, jobLine, primary, secondary, useAction } from './common';

const EMPTY = { title: '', company: '', description: '', location: '', workType: 'full_time', pay: '' };

export default function EmployerPage() {
  return (
    <RolePage role="employer" demoUser="employer-1" title="Hire by proof">
      {(call) => <Employer call={call} />}
    </RolePage>
  );
}

function Employer({ call }) {
  const [badges, setBadges] = useState([]);
  const [jobs, setJobs] = useState(null);
  const [posting, setPosting] = useState(false);
  const [shown, setShown] = useState({}); // the job opened from a notification
  const { busy, error, run } = useAction();
  const load = useCallback(() => run(async () => {
    const [all, mine] = await Promise.all([call('/api/hiring/badges'), call('/api/hiring/jobs')]);
    setBadges(all.badges);
    setJobs(mine);
  }), [call, run]);
  useEffect(() => { load(); }, [load]);

  const refreshJobs = () => call('/api/hiring/jobs').then(setJobs, (e) => console.error('Jobs not refreshed:', e.message));
  const showJob = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    setShown((old) => ({ id, times: (old.times ?? 0) + 1 }));
  };

  const setOpen = (job, open) => run(async () => {
    const saved = await call(`/api/hiring/jobs/${job.id}/status`, { open });
    setJobs((old) => old.map((j) => (j.id === job.id ? { ...j, ...saved } : j)));
  });

  if (!jobs) return <p role="status">{error || 'Loading…'}</p>;
  return (
    <div className="space-y-4">
      <Notifications call={call} onNew={refreshJobs} onOpen={showJob} />
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      {posting || !jobs.length ? (
        <JobForm
          call={call}
          badges={badges}
          onCancel={jobs.length ? () => setPosting(false) : null}
          onPosted={() => { setPosting(false); load(); }}
        />
      ) : (
        <button type="button" onClick={() => setPosting(true)} className={primary}>Post a job</button>
      )}
      {jobs.map((job) => (
        <article key={job.id} id={job.id} style={jobCardGrid} className={`${card} scroll-mt-4 space-y-3`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-extrabold">{job.title} · {job.company}{!job.open && ' (closed)'}</h2>
              <p className="text-sm">{jobLine(job)}</p>
            </div>
            <button type="button" disabled={busy} onClick={() => setOpen(job, !job.open)} className="min-h-11 text-sm font-bold underline">
              {job.open ? 'Close job' : 'Reopen job'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>Asks for</span>
            {job.badges.map((id) => <Badge key={id} badge={badges.find((b) => b.id === id)} />)}
          </div>
          <Candidates job={job} call={call} badges={badges} openedAt={shown.id === job.id ? shown.times : 0} />
        </article>
      ))}
    </div>
  );
}

function JobForm({ call, badges, onCancel, onPosted }) {
  const [form, setForm] = useState(EMPTY);
  const [picked, setPicked] = useState([]);
  const [advice, setAdvice] = useState('');
  const { busy, error, run } = useAction();

  const input = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }), className: field });

  const suggest = () => run(async () => {
    const reply = await call('/api/hiring/suggest', { title: form.title, description: form.description });
    setPicked(reply.badges);
    setAdvice(reply.badges.length
      ? `${reply.source === 'ai' ? 'AI suggestion' : 'Suggestion from keywords'}: ${reply.why} You can change it below.`
      : 'We have no badge that clearly fits this role yet. You can still pick any below.');
  });

  const create = (event) => {
    event.preventDefault();
    run(async () => {
      await call('/api/hiring/jobs', { ...form, badges: picked });
      onPosted();
    });
  };

  return (
    <form onSubmit={create} className={`${card} space-y-3`}>
      <h2 className="font-extrabold">Post a job</h2>
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-bold">Role<input {...input('title')} required minLength={2} maxLength={200} placeholder="Junior data analyst" /></label>
        <label className="text-sm font-bold">Company<input {...input('company')} required minLength={2} maxLength={200} /></label>
        <label className="text-sm font-bold">Location (optional)<input {...input('location')} maxLength={100} placeholder="Pune, or remote" /></label>
        <label className="text-sm font-bold">Pay (optional)<input {...input('pay')} maxLength={100} placeholder="₹25,000 a month" /></label>
      </div>
      <label className="block text-sm font-bold">Type of work
        <select {...input('workType')}>
          {Object.entries(WORK_TYPES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label className="block text-sm font-bold">What will this person do?
        <textarea {...input('description')} rows={3} maxLength={2000} placeholder="Plain words are fine." />
      </label>
      <button type="button" disabled={busy || form.title.trim().length < 2} onClick={suggest} className={secondary}>Suggest badges for this role</button>
      {advice && <p role="status" className="text-sm">{advice}</p>}
      <fieldset className="space-y-1">
        <legend className="text-sm font-bold">Badges a candidate must hold to apply</legend>
        <p className="text-xs">A level 2 badge also counts as level 1.</p>
        {badges.map((badge) => (
          <label key={badge.id} className="flex min-h-9 flex-wrap items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={picked.includes(badge.id)}
              onChange={(e) => setPicked(e.target.checked ? [...picked, badge.id] : picked.filter((id) => id !== badge.id))}
            />
            <Badge badge={badge} state={picked.includes(badge.id) ? 'passed' : 'not_passed'} />
            <span>{badge.about.en}</span>
          </label>
        ))}
      </fieldset>
      <button type="submit" disabled={busy || !picked.length} className={primary}>Post job</button>
      {onCancel && <button type="button" onClick={onCancel} className={`${secondary} ml-2`}>Cancel</button>}
    </form>
  );
}
