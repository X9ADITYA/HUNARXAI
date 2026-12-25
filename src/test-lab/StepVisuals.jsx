import './walkthrough.css';

/** What each step's animation shows. Only the kind of action: never where the answer is. */
const DEMOS = {
  'point-param': 'word',
  'point-table': 'word',
  'point-sum': 'word',
  'point-sort': 'word',
  rename: 'rename',
  'remove-args': 'remove',
};
export const demoFor = (step) => DEMOS[step.id] ?? (step.kind === 'point' ? 'line' : 'change');

const CAPTIONS = {
  word: { en: 'Click the word, then Submit', hi: 'वर्ड पर क्लिक, फिर जमा कीजिए' },
  line: { en: 'Click the line, then Submit', hi: 'लाइन पर क्लिक, फिर जमा कीजिए' },
  change: { en: 'Click and type', hi: 'क्लिक करके टाइप कीजिए' },
  rename: { en: 'Click and type, in every place', hi: 'हर जगह क्लिक करके टाइप कीजिए' },
  remove: { en: 'Click and delete', hi: 'क्लिक करके डिलीट कीजिए' },
};

const RING = 2 * Math.PI * 52;
const MARK = { done: '✓', missed: '–', wrong: '✕' }; // how a step ended

export function TimerBall({ phase, left, total, paused, talk }) {
  const open = phase === 'open';
  const urgent = open && !paused && left <= 3;
  const share = open ? left / total : 1;
  return (
    <div
      role="timer"
      aria-label={open ? `${left} seconds left${paused ? ', paused' : ''}` : 'Timer not running'}
      className={`timer-ball ${urgent ? 'is-urgent' : ''} ${paused ? 'is-paused' : ''} ${open ? 'is-open' : ''}`}
    >
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52" className="timer-track" />
        <circle cx="60" cy="60" r="52" className="timer-ring" strokeDasharray={RING} strokeDashoffset={RING * (1 - share)} />
      </svg>
      <span className="timer-face">
        {open ? (
          <>
            <b key={left} className="timer-number">{left}</b>
            {paused && <small>{talk === 'answering' ? 'answering' : talk === 'recording' ? 'listening' : 'paused'}</small>}
          </>
        ) : phase === 'speaking' ? (
          <>
            <Wave />
            <small>listen</small>
          </>
        ) : MARK[phase] ? <b>{MARK[phase]}</b> : null}
      </span>
    </div>
  );
}

function Wave() {
  return <span className="wave" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ animationDelay: `${i * 0.12}s` }} />)}</span>;
}

export function StepDots({ index, results }) {
  return (
    <ol className="flex gap-2" aria-label={`Step ${index + 1} of ${results.length}`}>
      {results.map((result, i) => (
        <li key={i} className={`step-dot ${result ?? (i === index ? 'now' : '')}`}>{MARK[result] ?? i + 1}</li>
      ))}
    </ol>
  );
}

const Bar = ({ x, y, w, className = '' }) => <rect x={x} y={y} width={w} height="10" rx="5" className={`bar ${className}`} />;

/** A made-up block of code, drawn as dashes, with a mouse doing the action. */
export function ActionDemo({ kind, lang }) {
  const typing = kind !== 'word' && kind !== 'line';
  return (
    <figure className="flex flex-col gap-1">
      <svg viewBox="0 0 260 104" className={`demo demo-${kind}`} role="img" aria-label={CAPTIONS[kind].en}>
        <rect width="260" height="104" rx="12" className="demo-card" />
        <rect x="10" y="58" width="240" height="18" rx="6" className="demo-row" />
        <Bar x={16} y={14} w={34} />
        <Bar x={56} y={14} w={54} />
        <Bar x={116} y={14} w={30} className="spot spot-2" />
        <Bar x={30} y={38} w={46} />
        <Bar x={82} y={38} w={64} className="spot spot-1" />
        <Bar x={152} y={38} w={40} />
        <Bar x={30} y={62} w={70} />
        <Bar x={106} y={62} w={48} />
        <Bar x={160} y={62} w={30} className="spot spot-3" />
        <Bar x={16} y={86} w={60} />
        {!typing && <g className="demo-submit"><rect x="196" y="80" width="54" height="18" rx="9" /><path d="M217 89 L221 93 L229 85" /></g>}
        {typing && <rect x="82" y="35" width="2" height="16" className="demo-caret" />}
        <g className="demo-mouse">
          <circle r="11" className="demo-click" />
          <path d="M0 0 L0 17 L4.5 13 L7.5 19.5 L10.5 18 L7.5 11.8 L13 11.5 Z" />
        </g>
      </svg>
      <figcaption className="text-center text-sm font-bold opacity-80">{CAPTIONS[kind][lang]}</figcaption>
    </figure>
  );
}

const ENDS = {
  done: { path: 'M25 41 L36 52 L56 30', en: 'Done!', hi: 'हो गया!' },
  missed: { path: 'M40 22 L40 42 L53 50', en: 'Time is up', hi: 'टाइम ख़त्म' },
  wrong: { path: 'M28 28 L52 52 M52 28 L28 52', en: 'Wrong', hi: 'गलत' },
};

/** Covers the code between steps, so one never jumps straight into the next. */
export function StepMoment({ phase, index, total, lang }) {
  if (phase === 'next') {
    return (
      <div key={`next-${index}`} className="moment is-next" role="status">
        <span className="moment-count">{index + 1}</span>
        <span className="moment-text">{lang === 'hi' ? `स्टेप ${index + 1}. सुनिए…` : `Step ${index + 1} of ${total}. Listen…`}</span>
      </div>
    );
  }
  const end = ENDS[phase];
  if (!end) return null;
  return (
    <div key={`${phase}-${index}`} className={`moment is-${phase}`} role="status">
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <circle cx="40" cy="40" r="34" />
        <path d={end.path} />
      </svg>
      <span className="moment-text">{end[lang]}</span>
    </div>
  );
}
