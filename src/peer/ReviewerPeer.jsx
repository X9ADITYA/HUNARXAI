import { useCallback, useEffect, useState } from 'react';
import { RolePage, card, field, primary, secondary, useAction } from '../hiring/common';
import BoardReplay from './BoardReplay';
import Recordings from './Recordings';
import ReportView from './ReportView';
import { whenText } from './logic';

const TRACKS = { web: 'Frontend + Backend', data: 'Python + SQL' };
const problem = 'text-sm font-bold text-[#D94618]';

export default function ReviewerPeer() {
  return (
    <RolePage role="reviewer" demoUser="reviewer-1" title="Peer teaching sessions">
      {(call) => <Sessions call={call} />}
    </RolePage>
  );
}

function Sessions({ call }) {
  const [sessions, setSessions] = useState(null);
  const [open, setOpen] = useState(null);
  const [draft, setDraft] = useState({ track: 'web', pace: 'full', at: '' });
  const { busy, error, run } = useAction();
  const load = useCallback(async () => {
    const reply = await call('/api/peer/sessions');
    setSessions(reply.sessions);
    return reply;
  }, [call]);
  useEffect(() => { run(load); }, [load, run]);

  const add = (startsAt) => run(async () => {
    await call('/api/peer/sessions', { track: draft.track, pace: draft.pace, startsAt });
    await load();
  });
  // Uses the server's clock, which decides when the test starts.
  const soon = () => run(async () => {
    const { serverNow } = await load();
    await call('/api/peer/sessions', { track: draft.track, pace: draft.pace, startsAt: new Date(Date.parse(serverNow) + 120_000).toISOString() });
    await load();
  });
  const set = (key) => (e) => setDraft({ ...draft, [key]: e.target.value });

  return (
    <div className="space-y-4">
      <form className={`${card} grid gap-3 sm:grid-cols-3`} onSubmit={(e) => { e.preventDefault(); add(new Date(draft.at).toISOString()); }}>
        <h2 className="font-extrabold sm:col-span-3">Add a session</h2>
        <label className="text-sm font-bold">Track
          <select value={draft.track} onChange={set('track')} className={field}>
            {Object.entries(TRACKS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="text-sm font-bold">Pace
          <select value={draft.pace} onChange={set('pace')} className={field}>
            <option value="full">Full</option>
            <option value="quick">Quick (for trying it out)</option>
          </select>
        </label>
        <label className="text-sm font-bold">Start, your local time
          <input type="datetime-local" required value={draft.at} onChange={set('at')} className={field} />
        </label>
        <div className="flex flex-wrap gap-2 sm:col-span-3">
          <button type="submit" disabled={busy} className={primary}>Add session</button>
          <button type="button" disabled={busy} onClick={soon} className={secondary}>Start in 2 minutes</button>
        </div>
      </form>
      {error && <p role="alert" className={problem}>{error}</p>}
      {!sessions && !error && <p role="status">Loading…</p>}
      {sessions?.length === 0 && <p>There are no sessions yet.</p>}
      {sessions?.map((s) => (
        <article key={s.id} className={`${card} space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-extrabold">{s.subjects.map((x) => x.en).join(' + ')}</h2>
              <p className="text-sm">{whenText(s.startsAt, 'en')} · {s.pace} · about {s.minutes} min · {s.booked}/{s.places} joined · <b>{s.status}</b></p>
            </div>
            <button type="button" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)} className={secondary}>{open === s.id ? 'Close' : 'Open reports'}</button>
          </div>
          {open === s.id && <Reports id={s.id} call={call} />}
        </article>
      ))}
      <button type="button" disabled={busy} onClick={() => run(load)} className="min-h-11 text-sm underline">Refresh</button>
    </div>
  );
}

function Reports({ id, call }) {
  const [students, setStudents] = useState(null);
  const { busy, error, run } = useAction();
  const load = useCallback(() => run(async () => setStudents((await call(`/api/peer/sessions/${id}/reports`)).students)), [call, id, run]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4 border-t border-[#DDE5FA] pt-3">
      {error && <p role="alert" className={problem}>{error}</p>}
      {!students && !error && <p role="status">Loading…</p>}
      {students?.length === 0 && <p>Nobody took part.</p>}
      {students?.map((s) => (
        <details key={s.candidateCode} className="rounded-xl border border-[#DDE5FA] p-3">
          <summary className="min-h-8 cursor-pointer font-bold">
            {s.candidateCode} · {s.group == null ? 'no group' : `group ${s.group}, place ${s.slot + 1}`} · report: {s.status}
          </summary>
          <div className="mt-3 space-y-4">
            {s.report && <ReportView report={s.report} lang="en" />}
            <Recordings call={call} audio={s.audio} video={s.video} />
            {s.group != null && <BoardReplay call={call} sessionId={id} code={s.candidateCode} />}
          </div>
        </details>
      ))}
      <button type="button" disabled={busy} onClick={load} className="min-h-11 text-sm underline">Refresh reports</button>
    </div>
  );
}
