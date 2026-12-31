// The admin panel: every student's tests, scores and recordings, by candidate code.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { RolePage, card, field, secondary, useAction } from '../hiring/common';
import StudentPage from './StudentPage';
import { FILTERS, SORTS, dateText, hasTests, plural, visibleStudents } from './logic';

export default function AdminPage() {
  const { candidateCode } = useParams();
  const [view, setView] = useState({ search: '', filter: 'all', sort: 'new' }); // kept while a student is open
  return (
    <RolePage role="reviewer" demoUser="reviewer-1" title={candidateCode ? `Student ${candidateCode}` : 'Students'}>
      {(call) => (
        <div className="space-y-4">
          <p className="rounded-xl bg-[#EBF1FF] p-4 text-sm text-[#1B2559]">
            Students appear by code only, to keep hiring blind. AI results are an assessment: they never change a score and never reject anyone. A person decides.
          </p>
          {candidateCode
            ? <StudentPage key={candidateCode} code={candidateCode} call={call} />
            : <Students call={call} view={view} setView={setView} />}
        </div>
      )}
    </RolePage>
  );
}

function Students({ call, view, setView }) {
  const [students, setStudents] = useState(null);
  const { busy, error, run } = useAction();
  const load = useCallback(() => run(async () => setStudents((await call('/api/admin/students')).students)), [call, run]);
  useEffect(() => { load(); }, [load]);
  const shown = visibleStudents(students ?? [], view);

  return (
    <div className="space-y-4">
      <nav aria-label="Reviewer pages" className="flex flex-wrap gap-4 text-sm font-bold text-[#2554E8] underline">
        <Link to="/reviewer">Review flagged tests</Link>
      </nav>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-bold">Search by code
          <input type="search" value={view.search} onChange={(e) => setView({ ...view, search: e.target.value })} placeholder="C-7K2M" className={field} />
        </label>
        <label className="text-sm font-bold">Sort by
          <select value={view.sort} onChange={(e) => setView({ ...view, sort: e.target.value })} className={field}>
            {Object.entries(SORTS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      </div>
      <div role="group" aria-label="Filter" className="flex flex-wrap gap-2">
        {Object.entries(FILTERS).map(([id, { name }]) => (
          <button key={id} type="button" aria-pressed={view.filter === id} onClick={() => setView({ ...view, filter: id })}
            className={`min-h-11 rounded-xl border border-[#2554E8] px-3 text-sm font-bold ${view.filter === id ? 'bg-[#2554E8] text-white' : 'bg-white text-[#2554E8]'}`}>
            {name}
          </button>
        ))}
      </div>
      {students && <AnalyseAll students={students.filter(hasTests)} call={call} onDone={load} />}
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      {!students && !error && <p role="status">Loading…</p>}
      {students && (
        <p role="status" className="text-sm">
          {students.length === 0 ? 'No students have signed up yet.'
            : shown.length === 0 ? 'No student matches this search and filter.'
              : `${shown.length} of ${plural(students.length, 'student')}`}
        </p>
      )}
      <ul className="space-y-2">
        {shown.map((s) => (
          <li key={s.candidateCode}>
            <Link to={`/admin/students/${encodeURIComponent(s.candidateCode)}`} className={`${card} flex flex-wrap items-center justify-between gap-x-4 gap-y-1 hover:border-[#2554E8]`}>
              <span className="w-28 font-extrabold">{s.candidateCode}</span>
              <span className="text-sm">
                {plural(s.attempts, 'main test')} · {plural(s.liveTests, 'live test')} · {plural(s.lessons, 'AI lesson')}{s.peerSessions > 0 && ` · ${plural(s.peerSessions, 'old group session')}`}
              </span>
              <span className="flex flex-wrap items-center gap-2 text-sm">
                {s.analysed && s.score != null ? <b className="rounded-full bg-[#EBF1FF] px-2 py-0.5 text-[#1B3FB8]">Score {s.score}</b> : <span className="opacity-70">Not analysed</span>}
                {s.needsReview > 0 && <b className="rounded-full bg-[#FFF3DC] px-2 py-0.5 text-[#8A5A00]">{s.needsReview} to review</b>}
                {s.passed > 0 && <b className="rounded-full bg-[#E2F7EE] px-2 py-0.5 text-[#0B7A55]">{s.passed} passed</b>}
                <span className="opacity-70">{s.lastActiveAt ? dateText(s.lastActiveAt) : 'No activity yet'}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <button type="button" disabled={busy} onClick={load} className="min-h-11 text-sm underline">{busy && students ? 'Refreshing…' : 'Refresh'}</button>
    </div>
  );
}

/** One student at a time, so the AI service is not flooded. */
function AnalyseAll({ students, call, onDone }) {
  const [at, setAt] = useState(null); // how many are finished, while it runs
  const [result, setResult] = useState('');
  const stopped = useRef(false);
  useEffect(() => () => { stopped.current = true; }, []);

  const start = async () => {
    stopped.current = false;
    setResult('');
    let scored = 0;
    let tried = 0;
    let problem = '';
    for (const { candidateCode } of students) {
      if (stopped.current) break;
      setAt(tried);
      try {
        await call(`/api/admin/students/${encodeURIComponent(candidateCode)}/analysis`, {});
        scored++;
      } catch (failure) {
        problem = `${candidateCode}: ${failure.message}`; // often a student without a finished test
      }
      tried++;
    }
    setAt(null);
    setResult(`${plural(scored, 'student')} analysed${tried > scored ? `, ${tried - scored} not. Last reason: ${problem}` : '.'}`);
    onDone();
  };

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {at === null ? <button type="button" disabled={!students.length} onClick={start} className={secondary}>Analyse all students with tests ({students.length})</button>
        : <button type="button" onClick={() => { stopped.current = true; }} className={secondary}>Stop after this one</button>}
      <p role="status">{at === null ? result : `Analysing ${at + 1} of ${students.length}…`}</p>
    </div>
  );
}
