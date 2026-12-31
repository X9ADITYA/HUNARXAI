// Every test under its skill, and the student's own results.
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Mic, Code2, Users } from 'lucide-react';
import { isOral } from '../test-lab/steps';
import LiveReplay from '../admin/LiveReplay';
import Submitted from './Submitted';
import NextInJob from './NextInJob';
import FilterChips from '../components/FilterChips';
import { Badge, RolePage, card, primary, secondary, testName, useAction } from '../hiring/common';
import { DISCUSSION, TEACHING, liveStanding, skillGroups, talkStanding, testLink } from './logic';

const STATE = {
  new: 'Not taken yet', passed: 'Passed', checking: 'Being checked', not_passed: 'Not passed yet',
  not_counted: 'A reviewer decided that it does not count', unfinished: 'Not finished',
  done: 'Done', report: 'Your report is being written', not_judged: 'Too little speech to give a score',
};
const GOOD = ['passed', 'done'];
const dateText = (iso) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

const TALKS = [
  { track: 'python', title: 'Python basics' },
  { track: 'web', title: 'Frontend and backend topics' },
  { track: 'data', title: 'Python and SQL topics' },
];

/** What the cards of one skill show. A new kind of test only has to be added here. */
function cardsOf(group, results) {
  if (group.id === TEACHING.id) {
    return TALKS.map(({ track, title }) => ({
      id: track, badge: DISCUSSION, Icon: Users, kind: 'Group discussion', title,
      facts: ['With another student', track === 'python' ? '5 minutes to teach, 5 for doubts, each' : 'You choose the length'],
      about: 'Teach one topic, learn one, and answer questions. An AI moderator leads it.',
      link: `/student/peer?track=${track}`,
      ...talkStanding(results.discussions.filter((talk) => talk.track === track)),
    }));
  }
  return group.tests.map((test) => ({
    id: test.id, badge: test.badge?.id ?? test.badge ?? test.id, Icon: isOral(test.id) ? Mic : Code2, kind: isOral(test.id) ? 'Oral test' : 'Live code test', title: test.title.en,
    facts: [`Level ${test.level}`, `${test.minutes ?? 5} minutes`, `${test.steps ?? 4} ${isOral(test.id) ? 'questions' : 'steps'}`],
    about: test.about?.en ?? 'Listen, then select or type in the code before the timer ends.',
    link: testLink(test.id),
    ...liveStanding(results.liveTests, test.id),
  }));
}

export default function TestsPage({ inApp }) {
  return (
    <RolePage role="student" demoUser="student-a" title="Tests" inApp={inApp}>
      {(call) => <Tests call={call} />}
    </RolePage>
  );
}

function Tests({ call }) {
  const [params, setParams] = useSearchParams();
  const skill = params.get('skill') ?? '';
  const [data, setData] = useState(null);
  const { busy, error, run } = useAction();
  const load = useCallback(() => run(async () => {
    const [{ tests }, results, mine] = await Promise.all([call('/api/hiring/tests'), call('/api/results'), call('/api/hiring/badges')]);
    setData({ catalog: tests, results, ...mine });
  }), [call, run]);
  useEffect(() => { load(); }, [load]);

  const problem = error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>;
  const refresh = <button type="button" disabled={busy} onClick={load} className="min-h-11 text-sm underline">Refresh</button>;
  if (!data) return problem ? <>{problem}{refresh}</> : <p role="status">Loading…</p>;
  const { catalog, results, badges, states } = data;
  const groups = skillGroups(catalog);
  const only = groups.filter((group) => group.id === skill);
  const tries = results.liveTests.filter((test) => test.state !== 'unfinished');
  const latest = params.has('submitted') ? tries[0] : null; // newest first
  const jobId = params.get('job');
  return (
    <div className="space-y-8">
      {problem}
      {latest && (
        <Submitted test={latest} name={testName(catalog, latest.testId)} badge={badges.find((b) => b.id === latest.testId)}
          load={load} onClose={() => setParams({}, { replace: true })} />
      )}
      {latest && jobId && <NextInJob jobId={jobId} />}
      <p>Pass a test to earn its badge. <Link to="/student/jobs" className="font-bold text-[#2554E8] underline">Jobs</Link> show which badges you still need. <a href="#results" className="font-bold text-[#2554E8] underline">See my results</a> · <Link to="/student/teach" className="font-bold text-[#2554E8] underline">Teach the AI</Link></p>
      <FilterChips label="Skill" options={groups.map((group) => [group.id, group.title.en])} value={only.length ? skill : ''}
        onChange={(id) => setParams(id ? { skill: id } : {}, { replace: true })} />
      {(only.length ? only : groups).map((group) => (
        <section key={group.id} aria-label={group.title.en} className="space-y-3">
          <div>
            <h2 className="font-display text-xl font-extrabold">{group.title.en}</h2>
            <p className="text-sm">{group.about.en}</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {cardsOf(group, results).map((test) => <TestCard key={test.id} test={test} badge={badges.find((b) => b.id === test.badge)} state={states[test.badge]} />)}
          </ul>
        </section>
      ))}
      <section id="results" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-xl font-extrabold">My results</h2>
        {!tries.length && !results.discussions.length && <p>You have not taken a test yet. Your scores will be here.</p>}
        {results.analysis && <Feedback analysis={results.analysis} />}
        {results.discussions.map((talk) => (
          <article key={talk.sessionId} className={`${card} flex flex-wrap items-center justify-between gap-2`}>
            <Summary title={`Group discussion: ${talk.subjects.map((s) => s.en).join(' + ')}`} at={talk.takenAt} state={talkStanding([talk]).state} />
            <span className="flex items-center gap-4">
              <Link to={`/student/peer/${talk.sessionId}`} className="font-bold text-[#2554E8] underline">See report</Link>
              <Score value={talk.score} />
            </span>
          </article>
        ))}
        {tries.map((test) => <Try key={test.id} test={test} name={testName(catalog, test.testId)} call={call} onChanged={load} />)}
      </section>
      {refresh}
    </div>
  );
}

const BADGE_TEXT = { passed: 'You have this badge', checking: 'This badge is being checked' };

function TestCard({ test: { Icon, ...test }, badge, state = 'not_passed' }) {
  return (
    <li className={`${card} flex flex-col gap-3`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#2554E8]"><Icon size={16} aria-hidden="true" />{test.kind}</p>
          <h3 className="font-extrabold">{test.title}</h3>
          <p className="text-sm">{test.facts.join(' · ')}</p>
        </div>
        <Score value={test.score} />
      </div>
      <p className="flex-1 text-sm">{test.about}</p>
      {badge && <p className="flex flex-wrap items-center gap-2 text-sm font-bold"><Badge badge={badge} state={state} />{BADGE_TEXT[state] ?? 'Pass to earn this badge'}</p>}
      <div className="flex items-center justify-between gap-2">
        <span className={`text-sm font-bold ${GOOD.includes(test.state) ? 'text-[#0B7A55]' : 'text-[#475586]'}`}>{STATE[test.state]}</span>
        <Link to={test.link} className={`${primary} inline-flex items-center`}>{test.state === 'new' ? 'Start' : 'Take again'}</Link>
      </div>
    </li>
  );
}

const Score = ({ value }) => (value === null || value === undefined ? null : <b className="font-display text-2xl font-extrabold">{value}%</b>);

const Summary = ({ title, at, state }) => (
  <span className="min-w-0">
    <b className="block font-extrabold">{title}</b>
    <span className="text-sm">{dateText(at)} · {STATE[state] ?? state}</span>
  </span>
);

function Feedback({ analysis }) {
  const list = (title, lines) => lines?.length > 0 && (
    <div><h4 className="font-bold">{title}</h4><ul className="list-disc pl-5">{lines.map((line, n) => <li key={n}>{line}</li>)}</ul></div>
  );
  return (
    <article className={`${card} space-y-2 text-sm`}>
      <div className="flex items-center justify-between gap-2"><h3 className="text-base font-extrabold">AI feedback</h3><Score value={analysis.score} /></div>
      <p>{analysis.summary}</p>
      {list('Strengths', analysis.strengths)}
      {list('To practise', analysis.toPractise)}
      <p className="opacity-70">The AI writes the text. Your score comes from your tests.</p>
    </article>
  );
}

function Try({ test, name, call, onChanged }) {
  const { busy, error, run } = useAction();
  const ask = () => run(async () => { await call(`/api/results/live-tests/${test.id}/ask-review`, {}); await onChanged(); });
  return (
    <details className={card}>
      <summary className="cursor-pointer">
        <span className="flex items-center justify-between gap-2"><Summary title={name} at={test.takenAt} state={test.state} /><Score value={test.score} /></span>
        <span className="text-sm font-bold text-[#2554E8] underline">{test.done} of {test.of} steps right: see each one</span>
      </summary>
      <div className="mt-3 space-y-3 border-t border-[#DDE5FA] pt-3 text-sm">
        <ol className="space-y-2">
          {test.results.map((step) => (
            <li key={step.id} className="flex justify-between gap-4">
              <span>{step.prompt.en}</span>
              <span className="shrink-0">
                <b className={step.passed ? 'text-[#0B7A55]' : 'text-[#D94618]'}>{step.passed ? 'Right' : 'Not right'}</b>
                {step.seconds != null && ` · ${step.seconds} s`}
              </span>
            </li>
          ))}
        </ol>
        {test.reviewNote && <p><b>Reviewer’s note:</b> {test.reviewNote}</p>}
        {test.mayAskReview && <button type="button" disabled={busy} onClick={ask} className={secondary}>Ask a person to review it</button>}
        {error && <p role="alert" className="font-bold text-[#D94618]">{error}</p>}
        <h4 className="font-bold">Watch my test</h4>
        <LiveReplay id={test.id} hasRecording={test.hasRecording ?? true} call={call} base="/api/results/live-tests" />
      </div>
    </details>
  );
}
