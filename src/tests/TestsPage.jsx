// Subject, then topic, then the types of test for it. Previous tests have a tab of their own.
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Code2, GraduationCap, Mic } from 'lucide-react';
import { isOral } from '../test-lab/steps';
import LiveReplay from '../admin/LiveReplay';
import Submitted from './Submitted';
import NextInJob from './NextInJob';
import { Badge, RolePage, card, primary, secondary, testName, useAction } from '../hiring/common';
import { TEACH_BADGE, lessonStanding, lessonState, liveStanding, skillGroups, talkStanding, testLink } from './logic';
import { topicsOf } from './topics';

const STATE = {
  new: 'Not taken yet', passed: 'Passed', checking: 'Being checked', not_passed: 'Not passed yet',
  not_counted: 'A reviewer decided that it does not count', unfinished: 'Not finished',
  done: 'Done', report: 'Your report is being written', not_judged: 'Too little speech to give a score', no_report: 'Saved, but the report could not be written',
};
const GOOD = ['passed', 'done'];
const BADGE_TEXT = { passed: 'You have this badge', checking: 'This badge is being checked' };
const dateText = (iso) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

const TYPES = {
  live: { Icon: Code2, name: { en: 'Live code test', hi: 'लाइव कोड टेस्ट' }, how: 'Hear each instruction, then point at or change the code before the timer ends.' },
  oral: { Icon: Mic, name: { en: 'Oral test', hi: 'ओरल टेस्ट' }, how: 'Look at a picture, hear the question and answer aloud.' },
  teach: { Icon: GraduationCap, name: { en: 'Teach the AI', hi: 'AI को पढ़ाइए' }, how: 'You are the teacher. Explain the code aloud, and the AI asks a doubt after each step.' },
};
const TEXT = {
  en: { tests: 'Tests', previous: 'Previous tests', none: 'You have not taken a test yet. Your scores will be here.', topics: (n) => `${n} ${n === 1 ? 'topic' : 'topics'}`, passed: (a, b) => `${a} of ${b} passed` },
  hi: { tests: 'टेस्ट', previous: 'पिछले टेस्ट', none: 'आपने अभी कोई टेस्ट नहीं दिया है। आपके स्कोर यहाँ दिखेंगे।', topics: (n) => `${n} टॉपिक`, passed: (a, b) => `${b} में से ${a} पास` },
};

/** Every test there is for a topic, each with the student's standing in it. */
function entriesOf(topic, results) {
  const tests = topic.tests.map((test) => ({
    id: test.id, type: isOral(test.id) ? 'oral' : 'live', badge: test.id, title: test.title.en,
    facts: `Level ${test.level} · ${test.minutes ?? 5} minutes · ${test.steps ?? 4} ${isOral(test.id) ? 'questions' : 'steps'}`,
    link: testLink(test.id), ...liveStanding(results.liveTests, test.id),
  }));
  const lessons = results.lessonTopics.filter((lesson) => lesson.language === topic.teach).map((lesson) => ({
    id: `teach-${lesson.id}`, type: 'teach', badge: TEACH_BADGE, title: lesson.title, facts: '3 short steps, with a report at the end',
    link: `/student/teach?topic=${lesson.id}`, ...lessonStanding(results.lessons, lesson.id),
  }));
  return [...tests, ...lessons];
}

const passedIn = (entries) => entries.filter((entry) => GOOD.includes(entry.state)).length;

export default function TestsPage({ inApp, lang = 'en' }) {
  return (
    <RolePage role="student" demoUser="student-a" title="Tests" inApp={inApp}>
      {(call) => <Tests call={call} lang={lang} />}
    </RolePage>
  );
}

function Tests({ call, lang }) {
  const t = TEXT[lang];
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const { busy, error, run } = useAction();
  const load = useCallback(() => run(async () => {
    const [{ tests }, scores, mine, lessonTopics, lessons] = await Promise.all([
      call('/api/hiring/tests'), call('/api/results'), call('/api/hiring/badges'), call('/api/teach/topics'), call('/api/teach')]);
    setData({ catalog: tests, results: { ...scores, lessonTopics, lessons }, ...mine });
  }), [call, run]);
  useEffect(() => { load(); }, [load]);

  const problem = error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>;
  const refresh = <button type="button" disabled={busy} onClick={load} className="min-h-11 text-sm underline">Refresh</button>;
  if (!data) return problem ? <>{problem}{refresh}</> : <p role="status">Loading…</p>;

  const { catalog, results, badges, states } = data;
  const subjects = skillGroups(catalog);
  const subject = subjects.find((s) => s.id === params.get('skill'));
  const topics = subject ? topicsOf(subject) : [];
  const topic = topics.find((x) => x.id === params.get('topic'));
  const previous = params.get('tab') === 'previous';
  const tries = results.liveTests.filter((test) => test.state !== 'unfinished');
  const latest = params.has('submitted') ? tries[0] : null; // newest first
  const jobId = params.get('job');
  const tab = (to, on, label) => (
    <Link to={to} aria-current={on ? 'page' : undefined}
      className={`inline-flex min-h-11 items-center rounded-xl px-4 font-bold ${on ? 'bg-[#2554E8] text-white' : 'text-[#2554E8]'}`}>{label}</Link>
  );
  return (
    <div className="space-y-6">
      {problem}
      {latest && (
        <Submitted test={latest} name={testName(catalog, latest.testId)} badge={badges.find((b) => b.id === latest.testId)}
          load={load} onClose={() => setParams({}, { replace: true })} />
      )}
      {latest && jobId && <NextInJob jobId={jobId} />}
      <nav aria-label={t.tests} className="inline-flex gap-1 rounded-2xl border border-[#DDE5FA] bg-white p-1">
        {tab('/student/tests', !previous, t.tests)}
        {tab('/student/tests?tab=previous', previous, `${t.previous} (${tries.length + results.discussions.length + given(results).length})`)}
      </nav>
      {previous ? <Previous tries={tries} results={results} catalog={catalog} call={call} onChanged={load} t={t} />
        : (
          <>
            {subject && <Trail subject={subject} topic={topic} t={t} lang={lang} />}
            {!subject && <Subjects subjects={subjects} results={results} t={t} lang={lang} />}
            {subject && !topic && <Topics subject={subject} topics={topics} results={results} t={t} lang={lang} />}
            {topic && <Types topic={topic} results={results} badges={badges} states={states} lang={lang} />}
          </>
        )}
      <p className="text-sm">Pass a test to earn its badge. <Link to="/student/jobs" className="font-bold text-[#2554E8] underline">Jobs</Link> show which badges you still need.</p>
      {refresh}
    </div>
  );
}

function Trail({ subject, topic, t, lang }) {
  const link = 'inline-flex min-h-11 items-center font-bold text-[#2554E8] underline';
  return (
    <nav aria-label="Where you are" className="flex flex-wrap items-center gap-2 text-sm">
      <Link to="/student/tests" className={link}>{t.tests}</Link>
      <ChevronRight size={16} aria-hidden="true" />
      {topic ? <Link to={`?skill=${subject.id}`} className={link}>{subject.title[lang]}</Link> : <b>{subject.title[lang]}</b>}
      {topic && <><ChevronRight size={16} aria-hidden="true" /><b>{topic.title[lang]}</b></>}
    </nav>
  );
}

const Progress = ({ done, of, label }) => (
  <span className="block space-y-1">
    <span className="block h-2 overflow-hidden rounded-full bg-[#DDE5FA]">
      <span className="block h-full rounded-full bg-[#0EA874]" style={{ width: `${of ? (100 * done) / of : 0}%` }} />
    </span>
    <span className="block text-xs text-[#475586]">{label}</span>
  </span>
);

const Kinds = ({ entries, lang }) => (
  <span className="flex flex-wrap gap-2">
    {[...new Set(entries.map((e) => e.type))].map((type) => {
      const { Icon, name } = TYPES[type];
      return <span key={type} className="inline-flex items-center gap-1 rounded-full bg-[#EBF1FF] px-2.5 py-1 text-xs font-bold text-[#2554E8]"><Icon size={14} aria-hidden="true" />{name[lang]}</span>;
    })}
  </span>
);

const open = `${card} flex h-full w-full hover:border-[#2554E8]`;

function Subjects({ subjects, results, t, lang }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {subjects.map((subject) => {
        const topics = topicsOf(subject);
        const entries = topics.flatMap((topic) => entriesOf(topic, results));
        return (
          <li key={subject.id}>
            <Link to={`?skill=${subject.id}`} className={`${open} flex-col gap-3`}>
              <span className="flex items-center justify-between"><b className="font-display text-xl font-extrabold">{subject.title[lang]}</b><ChevronRight aria-hidden="true" className="text-[#2554E8]" /></span>
              <span className="flex-1 text-sm">{subject.about[lang]}</span>
              <span className="text-sm font-bold">{t.topics(topics.length)}</span>
              <Progress done={passedIn(entries)} of={entries.length} label={t.passed(passedIn(entries), entries.length)} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Topics({ subject, topics, results, t, lang }) {
  return (
    <ul className="space-y-3">
      {topics.map((topic) => {
        const entries = entriesOf(topic, results);
        return (
          <li key={topic.id}>
            <Link to={`?skill=${subject.id}&topic=${topic.id}`} className={`${open} items-center gap-4`}>
              <span className="min-w-0 flex-1 space-y-2">
                <b className="block font-display text-lg font-extrabold">{topic.title[lang]}</b>
                <Kinds entries={entries} lang={lang} />
              </span>
              <span className="w-28 shrink-0"><Progress done={passedIn(entries)} of={entries.length} label={t.passed(passedIn(entries), entries.length)} /></span>
              <ChevronRight aria-hidden="true" className="shrink-0 text-[#2554E8]" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Types({ topic, results, badges, states, lang }) {
  const entries = entriesOf(topic, results);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {Object.entries(TYPES).map(([type, { Icon, name, how }]) => {
        const mine = entries.filter((entry) => entry.type === type);
        if (!mine.length) return null;
        return (
          <section key={type} aria-label={name[lang]} className={`${card} space-y-3`}>
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-extrabold"><Icon size={20} aria-hidden="true" className="text-[#2554E8]" />{name[lang]}</h2>
              <p className="text-sm">{how}</p>
            </div>
            <ul className="divide-y divide-[#DDE5FA] border-t border-[#DDE5FA]">
              {mine.map((entry) => {
                const badge = badges.find((b) => b.id === entry.badge);
                const state = states[entry.badge] ?? 'not_passed';
                return (
                  <li key={entry.id} className="space-y-2 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div><h3 className="font-extrabold">{entry.title}</h3><p className="text-sm">{entry.facts}</p></div>
                      <Score value={entry.score} />
                    </div>
                    {badge && <p className="flex flex-wrap items-center gap-2 text-sm"><Badge badge={badge} state={state} />{BADGE_TEXT[state] ?? 'Pass to earn this badge'}</p>}
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-sm font-bold ${GOOD.includes(entry.state) ? 'text-[#0B7A55]' : 'text-[#475586]'}`}>{STATE[entry.state]}</span>
                      <Link to={entry.link} className={`${primary} inline-flex items-center`}>{entry.state === 'new' ? 'Start' : 'Take again'}</Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** The lessons that were finished. */
const given = (results) => results.lessons.filter((lesson) => lesson.status !== 'open');

const when = (item) => Date.parse((item.test ?? item.talk ?? item.lesson).takenAt);
const newestFirst = (tries, talks, lessons) => [
  ...tries.map((test) => ({ test })), ...talks.map((talk) => ({ talk })), ...lessons.map((lesson) => ({ lesson })),
].sort((a, b) => when(b) - when(a));

function Previous({ tries, results, catalog, call, onChanged, t }) {
  return (
    <section id="results" aria-label={t.previous} className="space-y-3">
      {!tries.length && !results.discussions.length && !given(results).length && <p>{t.none}</p>}
      {results.analysis && <Feedback analysis={results.analysis} />}
      {newestFirst(tries, results.discussions, given(results)).map(({ test, talk, lesson }) => (test
        ? <Try key={test.id} test={test} name={testName(catalog, test.testId) ?? 'Live code test'} call={call} onChanged={onChanged} />
        : lesson ? (
          <article key={lesson.id} className={`${card} flex flex-wrap items-center justify-between gap-2`}>
            <Summary title={`Teach the AI: ${lesson.title}`} at={lesson.takenAt} state={lessonState(lesson.status)} />
            <span className="flex items-center gap-4">
              <Link to={`/student/teach?report=${lesson.id}`} className="font-bold text-[#2554E8] underline">See report</Link>
              <Score value={lesson.score} />
            </span>
          </article>
        ) : (
          <article key={talk.sessionId} className={`${card} flex flex-wrap items-center justify-between gap-2`}>
            <Summary title={`Old group session: ${talk.subjects.map((s) => s.en).join(' + ')}`} at={talk.takenAt} state={talkStanding([talk]).state} />
            <span className="flex items-center gap-4">
              <Link to={`/student/peer/${talk.sessionId}`} className="font-bold text-[#2554E8] underline">See report</Link>
              <Score value={talk.score} />
            </span>
          </article>
        )))}
    </section>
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
