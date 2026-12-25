import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import LiveReplay from '../admin/LiveReplay';
import { RolePage, card, field, primary, secondary, useAction } from './common';

export default function ReviewerPage() {
  return (
    <RolePage role="reviewer" demoUser="reviewer-1" title="Reviews students asked for">
      {(call) => <Queue call={call} />}
    </RolePage>
  );
}

function Queue({ call }) {
  const [items, setItems] = useState(null);
  const { error, run } = useAction();
  const load = useCallback(() => run(async () => setItems(await call('/api/hiring/reviews'))), [call, run]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <p className="text-sm">Only tests whose student asked for a person are here. Approving gives the badge; the score stays as it is.</p>
      <Link to="/reviewer/peer" className="inline-block font-bold text-[#2554E8] underline">Peer teaching sessions and reports</Link>
      <Link to="/admin" className="ml-4 inline-block font-bold text-[#2554E8] underline">All students</Link>
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      {items?.length === 0 && <p>Nothing is waiting.</p>}
      {items?.map((item) => <Item key={item.id} item={item} call={call} onDecided={load} />)}
      <button type="button" onClick={load} className="text-sm underline">Refresh</button>
    </div>
  );
}

function Item({ item, call, onDecided }) {
  const [note, setNote] = useState('');
  const { busy, error, run } = useAction();
  const decide = (decision) => run(async () => {
    await call(`/api/hiring/reviews/${item.id}`, { decision, note });
    onDecided();
  });

  return (
    <article className={`${card} space-y-2`}>
      <h2 className="font-extrabold">{item.candidateCode} · {item.testId} · {item.done}/{item.of} actions · {item.score}%</h2>
      <p className="text-sm font-bold">The student asked for a person to look.</p>
      {item.flags.length > 0 && (
        <ul className="list-disc pl-5 text-sm">
          {item.flags.map((flag, n) => (
            <li key={n}>{flag.reason.en} <span className="opacity-60">({flag.severity}, {flag.source})</span></li>
          ))}
        </ul>
      )}
      <LiveReplay id={item.id} hasRecording={item.hasRecording} call={call} />
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why? The student sees this (required)" aria-label="Note" className={field} />
      <button type="button" disabled={busy || note.trim().length < 3} onClick={() => decide('clear')} className={primary}>Approve: give the badge</button>
      <button type="button" disabled={busy || note.trim().length < 3} onClick={() => decide('confirm')} className={`${secondary} ml-2`}>Do not approve</button>
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
    </article>
  );
}
