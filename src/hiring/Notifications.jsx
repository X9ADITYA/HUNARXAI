// The employer's bell: who applied, by candidate code only.
import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { card, secondary, useAction } from './common';

const POLL_MS = 15_000;
const TITLE = document.title;
const timeText = (iso) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
const line = (item) => `${item.candidateCode} applied for ${item.jobTitle}`;

/** `onNew` runs when an application arrives while the page is open; `onOpen(jobId)` when one is chosen. */
export default function Notifications({ call, onNew, onOpen }) {
  const [news, setNews] = useState({ unseen: 0, items: [] });
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const known = useRef(null); // ids already on this page, so only later ones are announced
  const arrived = useRef(onNew);
  arrived.current = onNew;
  const { error, run } = useAction();

  useEffect(() => {
    let active = true;
    let timer;
    const look = async () => {
      try {
        const reply = await call('/api/hiring/notifications');
        if (!active) return;
        const fresh = known.current ? reply.items.filter((item) => !known.current.has(item.id)) : [];
        known.current = new Set(reply.items.map((item) => item.id));
        setNews(reply);
        if (fresh.length) {
          setMessage(fresh.length === 1 ? line(fresh[0]) : `${fresh.length} new applications`);
          arrived.current();
        }
      } catch (problem) {
        console.error('Notifications not refreshed:', problem.message);
      }
      if (active) timer = setTimeout(look, POLL_MS); // also in a hidden tab, for the number in its title
    };
    look();
    return () => { active = false; clearTimeout(timer); };
  }, [call]);

  useEffect(() => {
    document.title = news.unseen ? `(${news.unseen}) ${TITLE}` : TITLE;
    return () => { document.title = TITLE; };
  }, [news.unseen]);

  const toggle = () => {
    setOpen(!open);
    setMessage('');
    if (!open && news.unseen) {
      run(async () => {
        await call('/api/hiring/notifications/seen', {});
        setNews((old) => ({ ...old, unseen: 0 })); // the list keeps its "New" marks until the next refresh
      });
    }
  };

  return (
    <section aria-label="Notifications" className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" aria-expanded={open} onClick={toggle} className={`${secondary} inline-flex items-center gap-2 bg-white`}>
          <Bell size={18} aria-hidden="true" />Applications
          {news.unseen > 0 && <b className="rounded-full bg-[#D94618] px-2 text-sm text-white">{news.unseen} new</b>}
        </button>
        <p role="status" className="text-sm font-bold text-[#0B7A55]">{message}</p>
      </div>
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      {open && (
        <div className={card}>
          {news.items.length === 0 ? <p className="text-sm">No one has applied yet.</p> : (
            <ul className="divide-y divide-[#DDE5FA]">
              {news.items.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => { setOpen(false); onOpen(item.jobId); }} className="flex min-h-11 w-full flex-wrap items-center justify-between gap-x-4 text-left text-sm">
                    <span className={item.seen ? '' : 'font-bold'}>{line(item)}{!item.seen && ' · New'}</span>
                    <time dateTime={item.at} className="opacity-70">{timeText(item.at)}</time>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
