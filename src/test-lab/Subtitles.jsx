import { useEffect, useRef, useState } from 'react';
import { Wave } from './StepVisuals';

const GROUP = 5; // words on screen at once
const WORDS_PER_SECOND = 4;

/**
 * Like subtitles in a video: a few words at a time, gone once they are spoken.
 * `share` says how much of the sentence has been heard; without it, words appear at reading speed.
 */
export default function Subtitles({ line, share, hearing, onEnd }) {
  const [count, setCount] = useState(0); // words shown so far
  const latest = useRef({});
  const words = line ? line.text.split(/\s+/).filter(Boolean) : [];
  const id = line?.id;
  latest.current = { share, total: words.length };

  useEffect(() => {
    setCount(0);
    if (id === undefined) return undefined;
    const from = performance.now();
    const timer = setInterval(() => {
      const { share: heard, total } = latest.current;
      const passed = (performance.now() - from) / 1000;
      const target = Math.min(total, Math.ceil(heard ? heard() * total : passed * WORDS_PER_SECOND));
      setCount((now) => (now < target ? now + 1 : now)); // one at a time, so none is skipped
    }, 100);
    return () => clearInterval(timer);
  }, [id]);

  const shown = Math.min(count, words.length);
  const finished = !!line && !share && shown === words.length && words.length > 0;
  useEffect(() => {
    if (!finished) return undefined;
    const timer = setTimeout(onEnd, 900);
    return () => clearTimeout(timer);
  }, [finished, line?.text]);

  const start = Math.floor(Math.max(0, shown - 1) / GROUP) * GROUP;
  return (
    <div className="subtitles" aria-live="off">
      {shown > 0 ? (
        <p className={line.who === 'student' ? 'from-student' : 'from-helper'}>
          {words.slice(start, shown).map((word, i) => <span key={start + i}>{word} </span>)}
        </p>
      ) : hearing ? <Wave /> : null}
    </div>
  );
}
