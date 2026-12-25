// A student's recordings for reviewers: the video pieces in a row, then the voice pieces with what was said.
import { useEffect, useRef, useState } from 'react';
import { useAction } from '../hiring/common';

const PHASES = { teach: 'Teaching', doubts: 'Doubts', explain: 'Explaining to the AI', answer: 'Answering the AI' };
const problem = 'text-sm font-bold text-[#D94618]';
const action = 'min-h-11 font-bold text-[#2554E8] underline disabled:opacity-40';

const label = (piece) => `Round ${piece.round} · ${PHASES[piece.kind] ?? piece.kind} · step ${piece.phase + 1}`;
const inOrder = (pieces) => [...pieces].sort((a, b) => a.phase - b.phase || a.seq - b.seq);

export default function Recordings({ call, audio = [], video = [] }) {
  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <h3 className="font-extrabold">Video</h3>
        {video.length ? <Videos pieces={inOrder(video)} call={call} /> : <p className="text-sm">There is no video. The camera is optional.</p>}
      </section>
      <section className="space-y-2">
        <h3 className="font-extrabold">Voice and transcript</h3>
        {audio.length === 0 && <p className="text-sm">There is no audio.</p>}
        <ul className="space-y-2">{inOrder(audio).map((piece) => <Voice key={piece.id} piece={piece} call={call} />)}</ul>
      </section>
    </div>
  );
}

function Videos({ pieces, call }) {
  const [playing, setPlaying] = useState(null); // the id of the piece on screen
  const [url, setUrl] = useState(null);
  const [error, setError] = useState('');
  const next = useRef(null); // the piece after this one, fetched early so there is no gap
  const at = pieces.findIndex((piece) => piece.id === playing);
  const nextId = at >= 0 ? pieces[at + 1]?.id : undefined;

  useEffect(() => {
    if (!playing) return undefined;
    let active = true;
    let made;
    const load = (id) => call(`/api/peer/video/${id}`);
    const file = next.current?.id === playing ? next.current.file : load(playing);
    next.current = null;
    setUrl(null);
    setError('');
    file.then((blob) => {
      if (!active) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
      if (nextId) {
        next.current = { id: nextId, file: load(nextId) };
        next.current.file.catch(() => {}); // shown when its turn comes
      }
    }).catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; if (made) URL.revokeObjectURL(made); };
  }, [playing, nextId, call]);

  if (at < 0) return <button type="button" className={action} onClick={() => setPlaying(pieces[0].id)}>Play the video ({pieces.length} pieces)</button>;
  const firsts = pieces.filter((piece, n) => n === 0 || pieces[n - 1].phase !== piece.phase);
  const goNext = () => { if (nextId) setPlaying(nextId); };
  return (
    <div className="space-y-2 text-sm">
      <video src={url ?? undefined} controls autoPlay playsInline aria-label={label(pieces[at])} onEnded={goNext}
        onError={() => { if (url) setError('This piece cannot be played.'); }} className="aspect-[4/3] w-full max-w-sm rounded-xl bg-black" />
      <p role="status"><b>{label(pieces[at])}</b> · piece {at + 1} of {pieces.length}</p>
      {error && <p role="alert" className={problem}>{error}</p>}
      <div className="flex flex-wrap items-center gap-x-4">
        <button type="button" className={action} disabled={at === 0} onClick={() => setPlaying(pieces[at - 1].id)}>Previous piece</button>
        <button type="button" className={action} disabled={!nextId} onClick={goNext}>Next piece</button>
        <label>Go to{' '}
          <select value={pieces[at].phase} onChange={(e) => setPlaying(firsts.find((piece) => piece.phase === Number(e.target.value)).id)} className="min-h-11 rounded-xl border border-[#C9D5F5] bg-white px-2">
            {firsts.map((piece) => <option key={piece.phase} value={piece.phase}>{label(piece)}</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}

function Voice({ piece, call }) {
  const [url, setUrl] = useState(null);
  const { busy, error, run } = useAction();
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const listen = () => run(async () => setUrl(URL.createObjectURL(await call(`/api/peer/audio/${piece.id}`))));

  return (
    <li className="space-y-1 text-sm">
      <p><b>{label(piece)}</b>: {piece.text || <i>nothing written down</i>}</p>
      {url ? <audio src={url} controls autoPlay aria-label={label(piece)} className="h-10 w-full max-w-sm" />
        : <button type="button" disabled={busy} onClick={listen} aria-label={`Listen: ${label(piece)}`} className={action}>Listen</button>}
      {error && <p role="alert" className={problem}>{error}</p>}
    </li>
  );
}
