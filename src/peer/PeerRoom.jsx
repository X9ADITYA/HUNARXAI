import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { card, secondary } from '../hiring/common';
import NextInJob from '../tests/NextInJob';
import LiveCall from './LiveCall';
import MicCheck from './MicCheck';
import PeerShell, { jobOf, link, storedLang, useServerNow, warning, withStudent } from './PeerShell';
import ReportView from './ReportView';
import { clock, clockOffset, msLeft, whenText } from './logic';
import { canRunTest } from './recorder';
import { enterRoom } from './room';
import { TEXT } from './text';

export default function PeerRoom() {
  const { sessionId } = useParams();
  const [lang, setLang] = useState(() => storedLang(sessionId));
  const [live, setLive] = useState(false);
  return (
    <PeerShell lang={lang} onLang={setLang} wide={live} quiet={live}>
      {(api) => <RoomPage api={api} sessionId={sessionId} lang={lang} onLive={setLive} />}
    </PeerShell>
  );
}

function RoomPage({ api, sessionId, lang, onLive }) {
  const t = TEXT[lang];
  const [found, setFound] = useState(null); // { session, offset, ended }
  const [error, setError] = useState('');
  const [control, setControl] = useState(null);
  const [view, setView] = useState(null);
  const navigate = useNavigate();
  const seen = useRef(null); // the room's status, asked once because asking also marks the student present
  const live = view?.room?.status === 'live';

  useEffect(() => { onLive(live); }, [live, onLive]);
  useEffect(() => () => control?.leave(), [control]);

  // Before entering: which session this is, and whether the test is already over for this student.
  useEffect(() => {
    if (control) return undefined;
    let active = true;
    const look = async () => {
      try {
        const sentAt = Date.now();
        const reply = await api.sessions();
        const session = reply.sessions.find((s) => s.id === sessionId);
        if (session?.joined && session.status === 'live') seen.current ??= (await api.room(sessionId, 0)).status;
        if (!active) return;
        const ended = session?.status === 'over' ? 'finished' : ['finished', 'not_matched'].find((s) => s === seen.current);
        setFound({ session, offset: clockOffset(reply.serverNow, sentAt, Date.now()), ended });
        setError('');
      } catch (problem) {
        if (active) setError(problem.message);
      }
    };
    look();
    const timer = setInterval(look, 10_000);
    return () => { active = false; clearInterval(timer); };
  }, [api, sessionId, control]);

  const enter = (media) => {
    const room = enterRoom({ api, sessionId, media, onChange: setView });
    setView(room.view());
    setControl(room);
  };

  const job = jobOf() && <NextInJob jobId={jobOf()} />;
  const all = <Link to={withStudent('/student/peer')} className={link}>{t.toSessions}</Link>;

  if (!control) {
    if (!found) return <p role="status">{error ? <span className={warning}>{error}</span> : t.loading}</p>;
    const { session, offset } = found;
    if (!session) return <div className="space-y-3"><p>{t.notFound}</p>{all}</div>;
    if (!session.joined) return <div className="space-y-3"><p>{t.notJoined}</p>{all}</div>;
    if (found.ended === 'not_matched') return <NotMatched t={t} all={all} />;
    if (found.ended) return <><Report api={api} sessionId={sessionId} lang={lang} />{job}{all}</>;
    if (session.status === 'upcoming') {
      return <div className="space-y-3"><p>{t.notOpen} {t.opens}</p><p>{t.startsAt}: <b>{whenText(session.startsAt, lang)}</b></p>{all}</div>;
    }
    if (!canRunTest()) return <p role="alert" className={warning}>{t.badBrowser}</p>;
    return <MicCheck lang={lang} note={session.roomCode && session.status === 'open' ? <p className="font-bold">{t.startsWithFriend}</p> : <StartNote t={t} startsAt={session.startsAt} offset={offset} />} onReady={enter} />;
  }

  const { room } = view;
  const trouble = !view.online && !view.done && (
    <p role="status" className="rounded-xl bg-[#FFF4D6] px-3 py-2 text-sm font-bold text-[#6B4700]">
      {view.problem ? `${t.serverSaid} ${view.problem}` : t.reconnecting}
    </p>
  );
  if (live) return <>{trouble}<LiveCall view={view} control={control} lang={lang} /></>;
  if (!room || room.status === 'waiting') return <>{trouble}<Waiting t={t} room={room} offset={view.offset} onLeave={() => navigate(withStudent('/student/peer'))} /></>;
  if (room.status === 'not_matched') return <NotMatched t={t} all={all} />;
  return (
    <div className="space-y-4">
      <p className="font-display text-xl font-extrabold">{t.finished}</p>
      {!view.done && <p role="status" className="font-bold">{view.uploads.pending ? t.saving(view.uploads.pending) : t.savingLast}</p>}
      {view.uploads.lost > 0 && <p role="alert" className={warning}>{t.lost(view.uploads.lost)}</p>}
      {view.done && view.videoPending > 0 && <p role="status" className="font-bold">{t.sendingVideo(view.videoPending)}</p>}
      {view.done && <Report api={api} sessionId={sessionId} lang={lang} />}
      {view.done && job}
      {view.done && all}
    </div>
  );
}

function StartNote({ t, startsAt, offset }) {
  const left = msLeft(startsAt, useServerNow(offset));
  return <p className="font-bold">{left ? <>{t.startingIn} <span role="timer">{clock(left)}</span>. {t.enterBefore}</> : t.running}</p>;
}

function Waiting({ t, room, offset, onLeave }) {
  const now = useServerNow(offset);
  const left = room ? msLeft(room.startsAt, now) : 0;
  if (room?.roomCode && left > 60_000) return <Friend t={t} code={room.roomCode} onLeave={onLeave} />; // far away until both are in
  return (
    <section className={`${card} space-y-2 py-10 text-center`}>
      <h2 className="font-display text-xl font-extrabold">{t.waitingTitle}</h2>
      {left > 0 ? <p>{t.startingIn}<br /><b role="timer" className="font-mono text-4xl">{clock(left)}</b></p> : <p role="status">{room ? t.pairing : t.loading}</p>}
      {room && <p role="status">{t.here(room.checkedIn)}</p>}
    </section>
  );
}

function Friend({ t, code, onLeave }) {
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/student/peer?code=${code}`;
  const copy = () => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false));
  return (
    <section className={`${card} space-y-3 py-8 text-center`}>
      <h2 role="status" className="font-display text-xl font-extrabold">{t.waitingFriend}</h2>
      <p>{t.shareCode}</p>
      <p className="font-mono text-4xl font-extrabold tracking-widest">{code}</p>
      <p className="break-all text-sm">{url}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={copy} className={secondary}>{copied ? t.copied : t.copyLink}</button>
        <button type="button" onClick={onLeave} className="min-h-11 px-3 text-sm underline">{t.leaveRoom}</button>
      </div>
      <p className="text-sm">{t.startsWithFriend}</p>
    </section>
  );
}

function NotMatched({ t, all }) {
  return <div className="space-y-3"><p role="status">{t.notMatched}</p>{all}</div>;
}

export function Report({ api, sessionId, lang }) {
  const t = TEXT[lang];
  const [reply, setReply] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let timer;
    let active = true;
    const look = async () => {
      let again = 5000;
      try {
        const next = await api.report(sessionId);
        if (!active) return;
        setReply(next);
        setError('');
        if (next.status === 'ready' || next.status === 'none') return;
        if (next.status === 'failed') again = 15_000;
      } catch (problem) {
        if (!active) return;
        setError(problem.message);
      }
      timer = setTimeout(look, again);
    };
    look();
    return () => { active = false; clearTimeout(timer); };
  }, [api, sessionId]);

  return (
    <section className="space-y-3">
      <h2 className="font-display text-xl font-extrabold">{t.reportTitle}</h2>
      {error && <p role="alert" className={warning}>{error}</p>}
      {reply?.status === 'ready' ? <ReportView report={reply.report} lang={lang} />
        : <p role="status">{{ processing: t.processing, failed: t.reportFailed, none: t.noReport }[reply?.status] ?? t.loading}</p>}
    </section>
  );
}
