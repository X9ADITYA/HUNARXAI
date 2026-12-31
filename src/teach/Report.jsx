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

  const list = (title, lines) => lines?.length > 0 && (
    <div><h3 className="font-bold">{title}</h3><ul className="list-disc pl-5">{lines.map((line, n) => <li key={n}>{line}</li>)}</ul></div>
  );
  const report = session?.report;
  return (
    <div className="space-y-3">
      <button type="button" className={secondary} onClick={onBack}>Back to topics</button>
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      {!session && !error && <p role="status">Loading…</p>}
      {session?.status === 'processing' && <p role="status" className={card}>The AI is going through your recording and writing the report. This can take a minute or two…</p>}
      {session?.status === 'failed' && <p className={card}>The AI could not write a report this time. Your lesson is saved.</p>}
      {session?.status === 'open' && <p className={card}>This session was not finished.</p>}
      {report && (
        <article className={`${card} space-y-2 text-sm`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold">Your teaching report</h2>
            <b className="font-display text-2xl font-extrabold">{report.score}%</b>
          </div>
          {list('Explained well', report.explained)}
          {list('What was wrong', report.mistakes)}
          {list('What you missed', report.missed)}
          {list('What the AI noticed', report.noticed)}
        </article>
      )}
      {session?.steps?.map((step) => (
        <details key={step.n} className={`${card} text-sm`}>
          <summary className="cursor-pointer font-bold">Step {step.n}: {step.title}</summary>
          {step.heard && <p className="mt-2"><b>You said:</b> {step.heard}</p>}
          {step.notes && <p className="mt-2 whitespace-pre-wrap"><b>Your notes:</b> {step.notes}</p>}
          {step.question && <p className="mt-2"><b>AI asked:</b> {step.question}</p>}
          {step.answer && <p className="mt-2"><b>You answered:</b> {step.answer}</p>}
        </details>
      ))}
    </div>
  );
}
