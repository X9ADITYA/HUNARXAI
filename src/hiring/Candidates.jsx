// One job's candidates: anonymous until they accept an interview call.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge, field, primary, secondary, useAction } from './common';

const GROUPS = [
  ['new', 'New'],
  ['shortlisted', 'Shortlisted'],
  ['called', 'Interview calls'],
  ['passed_over', 'Passed over'],
];
const groupOf = (person) => (person.inviteStatus ? 'called' : person.stage);
const CALL = {
  pending: 'Interview call sent. Waiting for their answer (72 hours).',
  accepted: 'Accepted. You can contact them.',
  declined: 'They declined the interview call.',
  expired: 'They did not answer within 72 hours.',
};

/** A new `openedAt` opens the list, for example from a notification. */
export default function Candidates({ job, call, badges, openedAt = 0 }) {
  const [people, setPeople] = useState(null);
  const [group, setGroup] = useState('new');
  const { busy, error, run } = useAction();
  const fetchPeople = useCallback(async () => setPeople(await call(`/api/hiring/jobs/${job.id}/applicants`)), [call, job.id]);
  const listed = useRef(false);
  listed.current = people !== null;

  useEffect(() => {
    if (!openedAt) return;
    setGroup('new');
    run(fetchPeople);
  }, [openedAt, fetchPeople, run]);
  useEffect(() => { if (listed.current) run(fetchPeople); }, [job.applicants, fetchPeople, run]);

  const sort = (person, stage, note = person.note) => run(async () => {
    await call(`/api/hiring/jobs/${job.id}/applicants/${person.candidateCode}`, { stage, note });
    await fetchPeople();
  });
  const invite = (person) => run(async () => {
    await call(`/api/employer/jobs/${job.id}/invites`, { candidateCode: person.candidateCode });
    await fetchPeople();
    setGroup('called');
  });

  const shown = people?.filter((person) => groupOf(person) === group);
  return (
    <div className="space-y-3">
      <button type="button" disabled={busy} onClick={() => run(fetchPeople)} className={secondary}>
        {people ? 'Refresh candidates' : `Show candidates (${job.applicants})`}
      </button>
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      {people && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Candidate groups">
          {GROUPS.map(([id, name]) => (
            <button
              key={id}
              type="button"
              aria-pressed={group === id}
              onClick={() => setGroup(id)}
              className={`min-h-9 rounded-full px-3 text-sm font-bold ${group === id ? 'bg-[#1B2559] text-white' : 'bg-[#EBF1FF] text-[#1B2559]'}`}
            >
              {name} ({people.filter((person) => groupOf(person) === id).length})
            </button>
          ))}
        </div>
      )}
      {shown?.length === 0 && <p className="text-sm">{people.length ? 'No one here.' : 'No one has applied yet.'}</p>}
      {shown?.map((person) => (
        <div key={person.candidateCode} className="space-y-2 border-t border-[#DDE5FA] pt-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <b>{person.candidateCode}</b>
            {person.badges.map((id) => <Badge key={id} badge={badges.find((b) => b.id === id)} />)}
          </div>
          <p>
            {person.results.map((r) => `${badges.find((b) => b.id === r.testId)?.title.en ?? r.testId}: ${r.done} of ${r.of} tasks`).join(' · ')}
          </p>
          <p>
            {!person.hasResume ? 'No resume uploaded' : person.inviteStatus === 'accepted' ? 'Resume ready' : 'Resume ready, opens after they accept'}
            {person.integrity === 'reviewed' && ' · Test checked and cleared by a reviewer'}
          </p>
          <Note person={person} busy={busy} onSave={(note) => sort(person, person.stage, note)} />
          {person.inviteStatus ? <p className="font-bold">{CALL[person.inviteStatus]}</p> : (
            <div className="flex flex-wrap gap-2">
              {person.stage === 'shortlisted'
                ? <button type="button" disabled={busy} onClick={() => invite(person)} className={primary}>Call for interview</button>
                : <button type="button" disabled={busy} onClick={() => sort(person, 'shortlisted')} className={primary}>Shortlist</button>}
              {person.stage !== 'new' && <button type="button" disabled={busy} onClick={() => sort(person, 'new')} className={secondary}>Move back to new</button>}
              {person.stage !== 'passed_over' && <button type="button" disabled={busy} onClick={() => sort(person, 'passed_over')} className={secondary}>Pass over</button>}
            </div>
          )}
          {person.inviteStatus === 'accepted' && <Contact person={person} call={call} job={job} />}
        </div>
      ))}
    </div>
  );
}

function Note({ person, busy, onSave }) {
  const [note, setNote] = useState(person.note);
  return (
    <div className="flex gap-2">
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Private note" aria-label={`Private note about ${person.candidateCode}`} className={field} />
      {note !== person.note && <button type="button" disabled={busy} onClick={() => onSave(note)} className={secondary}>Save</button>}
    </div>
  );
}

function Contact({ person, call, job }) {
  const [who, setWho] = useState(null);
  const { busy, error, run } = useAction();
  const reveal = () => run(async () => setWho(await call(`/api/employer/invites/${person.inviteId}/identity`)));
  const download = () => run(async () => {
    const url = URL.createObjectURL(await call(`/api/hiring/invites/${person.inviteId}/resume`));
    const link = document.createElement('a');
    link.href = url;
    link.download = `resume-${person.candidateCode}.pdf`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  });

  return (
    <div className="space-y-2 rounded-xl bg-[#EBF1FF] p-3">
      {error && <p role="alert" className="font-bold text-[#D94618]">{error}</p>}
      {who ? (
        <>
          <p className="text-base font-extrabold">{who.name}</p>
          {who.college && <p>{who.college}</p>}
          <p>
            <a className="font-bold underline" href={`mailto:${who.email}?subject=${encodeURIComponent(`Interview: ${job.title} at ${job.company}`)}`}>{who.email}</a>
            {who.phone && <> · <a className="font-bold underline" href={`tel:${who.phone.replace(/[^0-9+]/g, '')}`}>{who.phone}</a></>}
          </p>
        </>
      ) : <button type="button" disabled={busy} onClick={reveal} className={primary}>Show contact details</button>}
      {person.hasResume && <button type="button" disabled={busy} onClick={download} className={`${secondary} ${who ? '' : 'ml-2'}`}>Download resume</button>}
    </div>
  );
}
