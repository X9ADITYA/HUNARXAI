import { useCallback, useEffect, useState } from 'react';
import { RolePage, card, field, primary, secondary, testName, useAction } from './common';

const EMPTY = { title: '', company: '', description: '' };

export default function EmployerPage() {
  return (
    <RolePage role="employer" demoUser="employer-1" title="Hire by proof">
      {(call) => <Employer call={call} />}
    </RolePage>
  );
}

function Employer({ call }) {
  const [catalog, setCatalog] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [picked, setPicked] = useState([]);
  const [why, setWhy] = useState('');
  const { busy, error, run } = useAction();
  const load = useCallback(() => run(async () => {
    const [tests, mine] = await Promise.all([call('/api/hiring/tests'), call('/api/hiring/jobs')]);
    setCatalog(tests.tests);
    setJobs(mine);
  }), [call, run]);
  useEffect(() => { load(); }, [load]);

  const input = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }), className: field });

  const suggest = () => run(async () => {
    const reply = await call('/api/hiring/suggest', { title: form.title, description: form.description });
    setPicked(reply.tests);
    setWhy(`${reply.source === 'ai' ? 'AI suggestion' : 'Suggestion from keywords'}: ${reply.why}`);
  });

  const create = (event) => {
    event.preventDefault();
    run(async () => {
      await call('/api/hiring/jobs', { ...form, tests: picked });
      setForm(EMPTY);
      setPicked([]);
      setWhy('');
      await load();
    });
  };

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      <form onSubmit={create} className={`${card} space-y-3`}>
        <h2 className="font-extrabold">Post a job</h2>
        <input {...input('title')} required minLength={2} placeholder="Job title" aria-label="Job title" />
        <input {...input('company')} required minLength={2} placeholder="Company" aria-label="Company" />
        <textarea {...input('description')} rows={3} placeholder="What will this person do? Plain words are fine." aria-label="Description" />
        <button type="button" disabled={busy || form.title.length < 2} onClick={suggest} className={secondary}>Suggest tests</button>
        {why && <p className="text-sm">{why}</p>}
        <fieldset className="space-y-1">
          <legend className="text-sm font-bold">A candidate must pass</legend>
          {catalog.map((test) => (
            <label key={test.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={picked.includes(test.id)}
                onChange={(e) => setPicked(e.target.checked ? [...picked, test.id] : picked.filter((id) => id !== test.id))}
              />
              {test.title.en} (level {test.level})
            </label>
          ))}
        </fieldset>
        <button type="submit" disabled={busy || !picked.length} className={primary}>Post job</button>
      </form>
      {jobs.map((job) => <Job key={job.id} job={job} call={call} catalog={catalog} />)}
    </div>
  );
}

function Job({ job, call, catalog }) {
  const [people, setPeople] = useState(null);
  const [names, setNames] = useState({});
  const { busy, error, run } = useAction();
  const load = () => run(async () => setPeople(await call(`/api/hiring/jobs/${job.id}/applicants`)));

  const invite = (code) => run(async () => {
    await call(`/api/employer/jobs/${job.id}/invites`, { candidateCode: code });
    setPeople(await call(`/api/hiring/jobs/${job.id}/applicants`));
  });
  const reveal = (person) => run(async () => {
    const identity = await call(`/api/employer/invites/${person.inviteId}/identity`);
    setNames((old) => ({ ...old, [person.candidateCode]: identity }));
  });

  return (
    <article className={card}>
      <h2 className="font-extrabold">{job.title} · {job.company}</h2>
      <p className="text-sm">Needs: {job.tests.map((id) => testName(catalog, id)).join(', ')}</p>
      <button type="button" disabled={busy} onClick={load} className={`${secondary} mt-2`}>
        {people ? 'Refresh candidates' : `Show candidates (${job.applicants})`}
      </button>
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      {people?.length === 0 && <p className="mt-2 text-sm">No one has applied yet.</p>}
      {people?.map((person) => (
        <div key={person.candidateCode} className="mt-3 border-t border-[#DDE5FA] pt-3 text-sm">
          <p className="font-bold">
            {person.candidateCode}{person.integrity === 'reviewed' && ' · checked by a reviewer'}
          </p>
          <p>{person.results.map((r) => `${testName(catalog, r.testId)}: ${r.done}/${r.of}`).join(' · ')}</p>
          {!person.inviteStatus && <button type="button" disabled={busy} onClick={() => invite(person.candidateCode)} className={primary}>Call for interview</button>}
          {person.inviteStatus && <p>Interview call: {person.inviteStatus}</p>}
          {person.inviteStatus === 'accepted' && !names[person.candidateCode] && (
            <button type="button" disabled={busy} onClick={() => reveal(person)} className={primary}>See who this is</button>
          )}
          {names[person.candidateCode] && (
            <p className="font-bold">{Object.values(names[person.candidateCode]).filter((v) => typeof v === 'string' && v).join(' · ')}</p>
          )}
        </div>
      ))}
    </article>
  );
}
