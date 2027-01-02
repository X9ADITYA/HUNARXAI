import { useEffect, useState } from 'react';
import { card, secondary } from '../hiring/common';

/** One session: its report (asked for again while it is being written) and what was said in each step. */
export default function Report({ api, id, onBack }) {
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let timer;
    let active = true;
    const load = async () => {
      try {
        const next = await api.get(id);
        if (!active) return;
        setSession(next);
        setError('');
        if (next.status === 'processing') timer = setTimeout(load, 3000);
      } catch (problem) {
        if (!active) return;
        setError(problem.message);
        timer = setTimeout(load, 5000);
      }
    };
    load();
    return () => { active = false; clearTimeout(timer); };
  }, [api, id]);

  return (
    <div className="space-y-3">
      <button type="button" className={secondary} onClick={onBack}>Back to topics</button>
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      {!session && !error && <p role="status">Loading…</p>}
      {session?.status === 'processing' && <p role="status" className={card}>The AI is going through your recording and writing the report. This can take a minute or two…</p>}
      {session?.status === 'failed' && <p className={card}>The AI could not write a report this time. Your lesson is saved.</p>}
      {session?.status === 'open' && <p className={card}>This session was not finished.</p>}
      {session && <LessonDetails lesson={session} own />}
    </div>
  );
}

/** The AI's report and each step. `own`: the student reads it; otherwise a reviewer, who also sees what was done on the screen. */
export function LessonDetails({ lesson, own = false }) {
  const list = (title, lines) => lines?.length > 0 && (
    <div><h3 className="font-bold">{title}</h3><ul className="list-disc pl-5">{lines.map((line, n) => <li key={n}>{line}</li>)}</ul></div>
  );
  const { report } = lesson;
  const [who, whose] = own ? ['You', 'Your'] : ['The student', 'Student’s'];
  const did = (title, text) => text && <div className="mt-2"><b>{title}</b><p className="whitespace-pre-wrap opacity-80">{text}</p></div>;
  return (
    <>
      {report && (
        <article className={`${card} space-y-2 text-sm`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold">{own ? 'Your teaching report' : 'Report by the AI'}</h2>
            <b className="font-display text-2xl font-extrabold">{report.score}%</b>
          </div>
          {list('Explained well', report.explained)}
          {list('What was wrong', report.mistakes)}
          {list(own ? 'What you missed' : 'What was missed', report.missed)}
          {list('What the AI noticed', report.noticed)}
        </article>
      )}
      {lesson.steps?.map((step) => (
        <details key={step.n} className={`${card} text-sm`}>
          <summary className="cursor-pointer font-bold">Step {step.n}: {step.title}</summary>
          {step.heard && <p className="mt-2"><b>{who} said:</b> {step.heard}</p>}
          {did('On the screen while teaching', step.actions)}
          {step.notes && <p className="mt-2 whitespace-pre-wrap"><b>{whose} notes:</b> {step.notes}</p>}
          {step.question && <p className="mt-2"><b>AI asked:</b> {step.question}</p>}
          {step.answer && <p className="mt-2"><b>{who} answered:</b> {step.answer}</p>}
          {did('On the screen while answering', step.answerActions)}
        </details>
      ))}
    </>
  );
}
