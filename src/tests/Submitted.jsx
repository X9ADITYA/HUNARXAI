// What a student sees on the Tests page just after submitting: the score, and the badge when it is earned.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award } from 'lucide-react';
import { card, primary, secondary } from '../hiring/common';
import { testLink } from './logic';
import './submitted.css';

const CHECK_MS = 5000;
const CHECKS = 36; // three minutes

export default function Submitted({ test, name, badge, load, onClose }) {
  const [checks, setChecks] = useState(0);
  const [seen, setSeen] = useState(false); // the badge animation was closed
  const waiting = test.state === 'checking' && test.reviewStatus === 'processing';

  // The recording is checked after submitting, so the badge arrives a little later.
  useEffect(() => {
    if (!waiting || checks >= CHECKS) return undefined;
    const timer = setTimeout(() => { setChecks(checks + 1); load(); }, CHECK_MS);
    return () => clearTimeout(timer);
  }, [waiting, checks, load]);

  return (
    <section aria-label="Test submitted" className={`${card} space-y-3 border-2 border-[#2554E8]`}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-extrabold text-[#0B7A55]">Test submitted</h2>
          <p className="font-bold">{name} · {test.done} of {test.of} steps right</p>
        </div>
        <b className="font-display text-3xl font-extrabold">{test.score}%</b>
      </div>
      <p role="status">
        {test.state === 'passed' ? 'You passed and earned the badge.'
          : waiting ? 'Checking your recording. Your badge will appear here in a minute or two.'
            : test.state === 'not_passed' ? 'Not passed this time. Take it again, or ask a person to review it under Previous tests.'
              : 'Your result is under Previous tests.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link to={testLink(test.testId)} className={`${primary} inline-flex items-center`}>Take again</Link>
        <Link to="/student/tests?tab=previous" onClick={onClose} className={`${secondary} inline-flex items-center`}>See my results</Link>
        <button type="button" onClick={onClose} className="min-h-11 text-sm underline">Close</button>
      </div>
      {test.state === 'passed' && !seen && (
        <div role="dialog" aria-modal="true" aria-label="Badge earned" className="badge-party" onClick={() => setSeen(true)}>
          {Array.from({ length: 24 }, (_, n) => <i key={n} style={{ '--n': n }} />)}
          <div className="badge-card">
            <span className="badge-medal"><Award size={72} aria-hidden="true" /></span>
            <p className="text-sm font-bold uppercase tracking-widest text-[#2554E8]">Badge earned</p>
            <h3 className="font-display text-3xl font-extrabold">{badge?.title.en ?? name}</h3>
            <button type="button" autoFocus onClick={() => setSeen(true)} className={primary}>Continue</button>
          </div>
        </div>
      )}
    </section>
  );
}
