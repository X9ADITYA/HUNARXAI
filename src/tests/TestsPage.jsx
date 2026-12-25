// Every test in one place, and the student's own scores.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Code2, Users } from 'lucide-react';
import { RolePage, card, primary, testName, useAction } from '../hiring/common';
import { DISCUSSION, liveStanding, talkStanding, testLink } from './logic';

const STATE = {
  new: 'Not taken yet', passed: 'Passed', checking: 'Being checked', not_passed: 'Not passed yet',
  not_counted: 'A reviewer decided that it does not count', unfinished: 'Not finished',
  done: 'Done', report: 'Your report is being written', not_judged: 'Too little speech to give a score',
};
const GOOD = ['passed', 'done'];
const dateText = (iso) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

/** Each entry is one card. A new kind of test only has to be added here. */
const allTests = (catalog, results) => [
  ...catalog.map((test) => ({
    id: test.id, icon: Code2, kind: 'Live code test', title: test.title.en,
    about: `Level ${test.level}. Listen, then point or type in the code before the timer ends. About 5 minutes.`,
    ...liveStanding(results.liveTests, test.id),
  })),
  {
    id: DISCUSSION, icon: Users, kind: 'With another student', title: 'Group discussion',
    about: 'Teach a topic to another student live, and learn one from them. An AI moderator leads it.',
    ...talkStanding(results.discussions),
  },
];

export default function TestsPage({ inApp }) {
  return (
    <RolePage role="student" demoUser="student-a" title="Tests" inApp={inApp}>
      {(call) => <Tests call={call} />}
    </RolePage>
  );
}

function Tests({ call }) {
  const [data, setData] = useState(null);
  const { busy, error, run } = useAction();
  const load = useCallback(() => run(async () => {
    const [{ tests }, results] = await Promise.all([call('/api/hiring/tests'), call('/api/results')]);
    setData({ catalog: tests, results });
  }), [call, run]);
  useEffect(() => { load(); }, [load]);

  const problem = error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>;
  const refresh = <button type="button" disabled={busy} onClick={load} className="min-h-11 text-sm underline">Refresh</button>;
  if (!data) return problem ? <>{problem}{refresh}</> : <p role="status">Loading…</p>;
  const { catalog, results } = data;
  return (
    <div className="space-y-6">
      {problem}
      <p>Pass a test to earn its badge. <Link to="/student/jobs" className="font-bold text-[#2554E8] underline">Jobs</Link> show which badges you still need.</p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {allTests(catalog, results).map((test) => <TestCard key={test.id} test={test} />)}
      </ul>
      <section className="space-y-3">
        <h2 className="font-display text-xl font-extrabold">My results</h2>
        {!results.liveTests.length && !results.discussions.length && <p>You have not taken a test yet.</p>}
        {results.discussions.map((talk) => (
          <article key={talk.sessionId} className={`${card} flex flex-wrap items-center justify-between gap-2`}>
            <Summary title={`Group discussion: ${talk.subjects.map((s) => s.en).join(' + ')}`} at={talk.takenAt} state={talkStanding([talk]).state} />
            <span className="flex items-center gap-4">
              <Link to={`/student/peer/${talk.sessionId}`} className="font-bold text-[#2554E8] underline">See report</Link>
              <Score value={talk.score} />
            </span>
          </article>
        ))}
        {results.liveTests.map((test) => <Try key={test.id} test={test} name={testName(catalog, test.testId)} />)}
      </section>
      {refresh}
    </div>
  );
}

function TestCard({ test }) {
  const Icon = test.icon;
  return (
    <li className={`${card} flex flex-col gap-3`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#2554E8]"><Icon size={16} aria-hidden="true" />{test.kind}</p>
          <h2 className="font-extrabold">{test.title}</h2>
        </div>
        <Score value={test.score} />
      </div>
      <p className="flex-1 text-sm">{test.about}</p>
      <div className="flex items-center justify-between gap-2">
        <span className={`text-sm font-bold ${GOOD.includes(test.state) ? 'text-[#0B7A55]' : 'text-[#475586]'}`}>{STATE[test.state]}</span>
        <Link to={testLink(test.id)} className={`${primary} inline-flex items-center`}>{test.state === 'new' ? 'Start' : 'Take again'}</Link>
      </div>
    </li>
  );
}

const Score = ({ value }) => (value === null ? null : <b className="font-display text-2xl font-extrabold">{value}%</b>);

const Summary = ({ title, at, state }) => (
  <span className="min-w-0">
    <b className="block font-extrabold">{title}</b>
    <span className="text-sm">{dateText(at)} · {STATE[state]}</span>
  </span>
);

function Try({ test, name }) {
  const head = <><Summary title={name} at={test.takenAt} state={test.state} /><Score value={test.score} /></>;
  const row = 'flex items-center justify-between gap-2';
  if (!test.results.length) return <article className={`${card} ${row}`}>{head}</article>;
  return (
    <details className={card}>
      <summary className="cursor-pointer">
        <span className={row}>{head}</span>
        <span className="text-sm font-bold text-[#2554E8] underline">{test.done} of {test.of} actions done: see each one</span>
      </summary>
      <ol className="mt-3 space-y-2 border-t border-[#DDE5FA] pt-3 text-sm">
        {test.results.map((step) => (
          <li key={step.id} className="flex justify-between gap-4">
            <span>{step.prompt.en}</span>
            <span className="shrink-0">
              <b className={step.passed ? 'text-[#0B7A55]' : 'text-[#D94618]'}>{step.passed ? 'Done' : 'Missed'}</b>
              {step.seconds != null && ` · ${step.seconds} s`}
            </span>
          </li>
        ))}
      </ol>
    </details>
  );
}
