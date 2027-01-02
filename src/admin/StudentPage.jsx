import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { card, primary, secondary, testName, useAction } from '../hiring/common';
import BoardReplay from '../peer/BoardReplay';
import Recordings from '../peer/Recordings';
import ReportView from '../peer/ReportView';
import { LessonDetails } from '../teach/Report';
import LiveReplay from './LiveReplay';
import { dateText, mayRecheck } from './logic';

const POLL_MS = 5000;
const problem = 'text-sm font-bold text-[#D94618]';
const TRACKS = { web: 'Frontend + Backend', python: 'Python basics', data: 'Python + SQL' };
const ATTEMPT = {
  in_progress: 'In progress', viva: 'In the viva', scoring: 'Being scored', passed: 'Passed', failed: 'Not passed',
  under_review: 'Waiting for a person to review it', rejected: 'Rejected by a reviewer', retest: 'Does not count; a retest was given',
};
const REVIEW = {
  processing: 'The automatic check is running.', clear: 'The automatic check found nothing to look at.',
  requested: 'The student asked for a person to look at it.', approved: 'A person approved it: the badge is given.',
  declined: 'A person looked at it and did not approve it.', cleared: 'A reviewer cleared it: the test counts.',
  confirmed: 'A reviewer decided that it does not count.',
};
const LESSON = {
  open: 'Started, not finished', processing: 'The AI is writing the report. This page updates by itself.',
  ready: 'Finished', failed: 'Finished. The AI could not write a report.',
};
const REPORT = {
  none: 'No group, so there is no report.', processing: 'The report is not ready yet. This page updates by itself.',
  ready: 'The report is ready.', failed: 'The report could not be made. It is tried again by itself.',
};

export default function StudentPage({ code, call }) {
  const [student, setStudent] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const { busy, error, run } = useAction();
  const asked = useRef(0);
  const load = useCallback(async () => {
    const mine = ++asked.current;
    const reply = await call(`/api/admin/students/${encodeURIComponent(code)}`);
    if (mine === asked.current) setStudent(reply); // a slow older reply must not hide a newer one
  }, [call, code]);
  useEffect(() => { window.scrollTo(0, 0); run(load); }, [load, run]);
  useEffect(() => { call('/api/hiring/tests').then((reply) => setCatalog(reply.tests), () => {}); }, [call]);

  const waiting = student?.liveTests.some((t) => t.reviewStatus === 'processing') || student?.lessons.some((l) => l.status === 'processing')
    || student?.peer.some((p) => p.status === 'processing');
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setInterval(() => { if (!document.hidden) load().catch(() => {}); }, POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, load]);

  const again = async (path) => {
    await call(path, {});
    await load();
  };

  return (
    <div className="space-y-8">
      <Link to="/admin" className="inline-block font-bold text-[#2554E8] underline">← All students</Link>
      {error && <p role="alert" className={problem}>{error}</p>}
      {!student && !error && <p role="status">Loading…</p>}
      {!student && error && <button type="button" disabled={busy} onClick={() => run(load)} className={`${secondary} block`}>Try again</button>}
      {student && (
        <>
          <Analysis analysis={student.analysis} catalog={catalog} onRun={() => again(`/api/admin/students/${encodeURIComponent(code)}/analysis`)} />
          <Section title="Main test" empty="This student has not taken the main test." items={student.attempts}>
            {(attempt) => <Attempt key={attempt.id} attempt={attempt} />}
          </Section>
          <Section title="Live code tests" empty="This student has not taken a live code test." items={student.liveTests}>
            {(test) => <LiveTest key={test.id} test={test} name={testName(catalog, test.testId)} call={call} onAgain={again} />}
          </Section>
          <Section title="Teach the AI" empty="This student has not taught the AI yet." items={student.lessons}>
            {(lesson) => <Lesson key={lesson.id} lesson={lesson} call={call} />}
          </Section>
          {student.peer.length > 0 && (
            <Section title="Old group sessions" items={student.peer}>
              {(peer) => <Peer key={peer.sessionId} peer={peer} code={code} call={call} onAgain={again} />}
            </Section>
          )}
          <button type="button" disabled={busy} onClick={() => run(load)} className="min-h-11 text-sm underline">Refresh</button>
        </>
      )}
    </div>
  );
}

function Analysis({ analysis, catalog, onRun }) {
  const { busy, error, run } = useAction();
  const list = (title, lines) => lines.length > 0 && (
    <div>
      <h3 className="font-bold">{title}</h3>
      <ul className="list-disc pl-5">{lines.map((line, n) => <li key={n}>{line}</li>)}</ul>
    </div>
  );
  return (
    <section aria-label="AI analysis" className={`${card} space-y-3 text-sm`}>
      <h2 className="font-display text-xl font-extrabold">AI analysis</h2>
      {analysis ? (
        <>
          {analysis.score != null && <p><b className="font-display text-3xl font-extrabold">{analysis.score}</b> of 100</p>}
          <p className="text-base">{analysis.summary}</p>
          {!analysis.aiReviewed && <p className="font-bold text-[#8A5A00]">The AI was not available, so this text only repeats the numbers. You can run it again.</p>}
          {list('Strengths', analysis.strengths)}
          {list('To practise', analysis.toPractise)}
          <p>Based on: {analysis.basedOn.map((item) => `${item.name === 'discussion' ? 'Old group session' : testName(catalog, item.name)} ${item.score}%`).join(' · ')}</p>
          <p className="opacity-70">{dateText(analysis.at)}</p>
        </>
      ) : <p>Not analysed yet.</p>}
      <p className="opacity-70">The score is the average of the best result in each test. The AI only writes the text.</p>
      <button type="button" disabled={busy} onClick={() => run(onRun)} className={analysis ? secondary : primary}>{busy ? 'Analysing…' : analysis ? 'Run again' : 'Run AI analysis'}</button>
      {error && <p role="alert" className={problem}>{error}</p>}
    </section>
  );
}

function Section({ title, empty, items, children }) {
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="font-display text-xl font-extrabold">{title}</h2>
      {items.length === 0 ? <p className="text-sm">{empty}</p> : items.map(children)}
    </section>
  );
}

function Attempt({ attempt }) {
  return (
    <article className={`${card} space-y-2`}>
      <h3 className="font-extrabold">{attempt.roleId} · attempt {attempt.number}</h3>
      <p className="text-sm">{dateText(attempt.startedAt)} · {ATTEMPT[attempt.status] ?? attempt.status}</p>
      {attempt.total === null ? <p className="text-sm">There is no score yet.</p> : (
        <p><b className="font-display text-2xl font-extrabold">{attempt.total}</b> of 100 <span className="text-sm opacity-70">(60 to pass, decided by hidden tests)</span></p>
      )}
      <ul className="grid gap-3 sm:grid-cols-2">
        {attempt.breakdown.map((part) => (
          <li key={part.skill} className="text-sm">
            <p className="flex justify-between gap-2"><span>{part.skill}</span><b>{part.score}/{part.max}</b></p>
            <div aria-hidden="true" className="h-2 overflow-hidden rounded bg-[#DDE5FA]">
              <div className="h-full bg-[#2554E8]" style={{ width: `${part.max ? (100 * part.score) / part.max : 0}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </article>
  );
}

function LiveTest({ test, name, call, onAgain }) {
  const running = test.reviewStatus === 'processing';
  const [startedAt, setStartedAt] = useState(null); // of a check started on this page
  const again = async () => {
    await onAgain(`/api/admin/live-tests/${test.id}/recheck`);
    setStartedAt(new Date().toISOString());
  };
  return (
    <article className={`${card} space-y-3`}>
      <div>
        <h3 className="font-extrabold">{name}{test.score != null && ` · ${test.score}%`} · {test.done}/{test.of} actions{test.passed && <span className="text-[#0B7A55]"> · Passed</span>}</h3>
        <p className="text-sm">{test.finishedAt ? <>Submitted {dateText(test.finishedAt)} · {REVIEW[test.reviewStatus] ?? test.reviewStatus}</> : <><b>Started, not submitted</b> · {dateText(test.createdAt)}</>}</p>
        <p className="text-sm">Received: video {test.hasRecording ? '✓' : '✗ (none)'} · mouse and typing {test.hasMouse ? '✓' : '✗ (none)'}</p>
        {test.reviewStatus === 'requested' && <Link to="/reviewer" className="text-sm font-bold text-[#2554E8] underline">Decide in the review queue</Link>}
      </div>
      <ol className="space-y-1 text-sm">
        {test.results.map((step) => (
          <li key={step.id} className="flex flex-wrap justify-between gap-x-4">
            <span className="min-w-0 flex-1">{step.prompt.en}</span>
            <span>
              <b className={step.passed ? 'text-[#0B7A55]' : 'text-[#D94618]'}>{step.passed ? 'Done' : 'Not done'}</b>
              {step.seconds != null && ` · ${step.seconds} s`}{step.repeats > 0 && ` · repeated ${step.repeats}×`}
            </span>
          </li>
        ))}
      </ol>
      {test.finishedAt && !running && (
        <div className="text-sm">
          <h4 className="font-bold">Automatic check</h4>
          <p>{test.aiReviewed ? 'AI watched the recording.' : 'Checked by screen rules only.'} {test.flags.length === 0 && 'There are no flags.'}</p>
          <ul className="list-disc pl-5">
            {test.flags.map((flag, n) => (
              <li key={n}>{flag.reason.en} <span className="opacity-70">({[flag.severity, flag.source].filter(Boolean).join(', ')})</span></li>
            ))}
          </ul>
        </div>
      )}
      {test.reviewNote && <p className="text-sm"><b>Reviewer’s note:</b> {test.reviewNote}</p>}
      {(test.hasRecording || test.hasMouse) && <LiveReplay id={test.id} hasRecording={test.hasRecording} call={call} />}
      {running && <p role="status" className="text-sm font-bold">Checking… this page updates by itself.</p>}
      {mayRecheck(running && startedAt ? { ...test, finishedAt: startedAt } : test, Date.now()) && (
        <Again label={running ? 'Taking too long? Run the AI check again' : 'Run the AI check again'} onYes={again}>
          The flags are replaced by the new result. The score stays the same.
        </Again>
      )}
    </article>
  );
}

function Lesson({ lesson, call }) {
  const [film, setFilm] = useState(null);
  const { busy, error, run } = useAction();
  const load = () => run(async () => setFilm(URL.createObjectURL(await call(`/api/admin/lessons/${lesson.id}/recording`))));
  useEffect(() => () => { if (film) URL.revokeObjectURL(film); }, [film]);
  // Browser recordings do not say how long they are. Going to the end once makes the player find out.
  const known = ({ currentTarget: shown }) => { if (!Number.isFinite(shown.duration)) shown.currentTime = 1e7; };
  const found = ({ currentTarget: shown }) => { if (Number.isFinite(shown.duration)) shown.currentTime = 0; };
  return (
    <article className={`${card} space-y-3`}>
      <div>
        <h3 className="font-extrabold">{lesson.title}{lesson.report && ` · ${lesson.report.score}%`}{lesson.taught && <span className="text-[#0B7A55]"> · Badge earned</span>}</h3>
        <p className="text-sm">{dateText(lesson.takenAt)} · {LESSON[lesson.status] ?? lesson.status}</p>
      </div>
      {film ? <video src={film} controls playsInline onLoadedMetadata={known} onDurationChange={found} aria-label="Recording of the lesson" className="w-full max-w-md rounded-xl bg-black" />
        : lesson.hasRecording ? <button type="button" disabled={busy} onClick={load} className={secondary}>{busy ? 'Loading…' : 'Play the recording'}</button>
          : <p className="text-sm">No recording was received.</p>}
      {error && <p role="alert" className={problem}>{error}</p>}
      <LessonDetails lesson={lesson} />
    </article>
  );
}

function Peer({ peer, code, call, onAgain }) {
  return (
    <article className={`${card} space-y-4`}>
      <div>
        <h3 className="font-extrabold">{TRACKS[peer.track] ?? peer.track}{peer.score != null && ` · ${peer.score}%`}</h3>
        <p className="text-sm">{dateText(peer.startsAt)} · {peer.pace} · <span role="status">{REPORT[peer.status] ?? peer.status}</span></p>
      </div>
      {peer.report && <ReportView report={peer.report} lang="en" />}
      {(peer.status === 'ready' || peer.status === 'failed') && (
        <Again label="Run the AI check again" onYes={() => onAgain(`/api/admin/peer-sessions/${peer.sessionId}/students/${encodeURIComponent(code)}/recheck`)}>
          This makes the report again for everyone in this student’s group. No test score changes.
        </Again>
      )}
      <Recordings call={call} audio={peer.audio} video={peer.video} />
      <BoardReplay call={call} sessionId={peer.sessionId} code={code} />
    </article>
  );
}

function Again({ label, onYes, children }) {
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();
  const yes = () => run(async () => { await onYes(); setAsking(false); });
  return (
    <div className="space-y-2 text-sm">
      {!asking ? <button type="button" onClick={() => setAsking(true)} className={secondary}>{label}</button> : (
        <div role="group" aria-label={label} className="space-y-2 rounded-xl bg-[#F4F7FF] p-3">
          <p>{children}</p>
          <button type="button" autoFocus disabled={busy} onClick={yes} className={primary}>{busy ? 'Starting…' : 'Run it again'}</button>
          <button type="button" disabled={busy} onClick={() => setAsking(false)} className={`${secondary} ml-2`}>Cancel</button>
        </div>
      )}
      {error && <p role="alert" className={problem}>{error}</p>}
    </div>
  );
}
