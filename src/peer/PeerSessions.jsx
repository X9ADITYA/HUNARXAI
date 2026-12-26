import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { card, field, primary, secondary, useAction } from '../hiring/common';
import PeerShell, { link, rememberLang, storedLang, warning, withStudent } from './PeerShell';
import { whenText } from './logic';
import { TEXT } from './text';

export default function PeerSessions({ inApp, lang: appLang }) {
  const [lang, setLang] = useState(() => appLang ?? storedLang());
  return (
    <PeerShell lang={lang} onLang={setLang} inApp={inApp}>
      {(api) => <Sessions api={api} lang={lang} onLang={setLang} />}
    </PeerShell>
  );
}

function Sessions({ api, lang, onLang }) {
  const t = TEXT[lang];
  const [sessions, setSessions] = useState(null);
  const [joining, setJoining] = useState(null);
  const { busy, error, run } = useAction();
  const load = useCallback(async () => setSessions((await api.sessions()).sessions), [api]);

  useEffect(() => {
    run(load);
    const timer = setInterval(() => load().catch((e) => console.error('List not refreshed:', e.message)), 20_000);
    return () => clearInterval(timer);
  }, [load, run]);

  const join = (id) => run(async () => {
    await api.join(id, lang);
    rememberLang(id, lang);
    setJoining(null);
    await load();
  });
  const leave = (id) => run(async () => { await api.leave(id); await load(); });

  return (
    <div className="space-y-4">
      <section className={`${card} space-y-2`}>
        <h2 className="font-extrabold">{t.howTitle}</h2>
        <ol className="list-decimal space-y-1 pl-5 text-sm">{t.how.map((line) => <li key={line}>{line}</li>)}</ol>
        <p className="text-sm">{t.howNeeds}</p>
      </section>

      <StartNow api={api} lang={lang} onLang={onLang} />

      <div>
        <h2 className="font-display text-xl font-extrabold">{t.upcoming}</h2>
        <p className="text-sm">{t.localTime} {t.opens}</p>
      </div>
      {error && <p role="alert" className={warning}>{error}</p>}
      {!sessions && !error && <p role="status">{t.loading}</p>}
      {sessions?.length === 0 && <p>{t.noSessions}</p>}
      {sessions?.map((s) => {
        const before = s.status === 'upcoming' || s.status === 'open';
        const left = Math.max(0, s.places - s.booked);
        return (
          <article key={s.id} className={`${card} space-y-3`}>
            <div>
              <h3 className="font-extrabold">{s.subjects.map((x) => x[lang]).join(' + ')}</h3>
              {s.roomCode && s.status === 'open' ? <p>{t.myRoom}: <b className="font-mono">{s.roomCode}</b></p> : <p><time dateTime={s.startsAt}>{whenText(s.startsAt, lang)}</time></p>}
              <p className="text-sm opacity-70">
                {[t.minutes(s.minutes), s.pace === 'quick' && t.quick, before && (left ? t.places(left) : t.full), s.status === 'live' && t.now, s.status === 'over' && t.over].filter(Boolean).join(' · ')}
              </p>
            </div>
            {s.joined ? (
              <div className="flex flex-wrap items-center gap-3">
                {before && <span className="font-bold text-[#0B7A55]">{t.joined}</span>}
                {(s.status === 'open' || s.status === 'live') && <Link to={withStudent(`/student/peer/${s.id}`)} className={`${primary} inline-flex items-center`}>{t.enter}</Link>}
                {s.status === 'over' && <Link to={withStudent(`/student/peer/${s.id}`)} className={link}>{t.seeReport}</Link>}
                {before && <button type="button" disabled={busy} onClick={() => leave(s.id)} className="min-h-11 text-sm underline">{t.leave}</button>}
              </div>
            ) : !before ? <p className="text-sm">{t.started}</p> : joining === s.id ? (
              <Consent lang={lang} onLang={onLang} busy={busy} onJoin={() => join(s.id)} onCancel={() => setJoining(null)} />
            ) : (
              <button type="button" disabled={!left} onClick={() => setJoining(s.id)} className={primary}>{t.join}</button>
            )}
          </article>
        );
      })}
      <button type="button" disabled={busy} onClick={() => run(load)} className="min-h-11 text-sm underline">{t.refresh}</button>
    </div>
  );
}

/** Two friends begin at once, without a planned session. */
function StartNow({ api, lang, onLang }) {
  const t = TEXT[lang];
  const navigate = useNavigate();
  const [code, setCode] = useState(() => new URLSearchParams(window.location.search).get('code') ?? '');
  const [asking, setAsking] = useState(code ? 'join' : null); // 'open' or 'join', once the student has chosen
  const [track, setTrack] = useState(() => {
    const asked = new URLSearchParams(window.location.search).get('track');
    return ['web', 'data'].includes(asked) ? asked : 'python';
  });
  const [pace, setPace] = useState('full');
  const { busy, error, run } = useAction();
  const go = () => run(async () => {
    const room = asking === 'join' ? await api.joinRoom(code.trim(), lang) : await api.openRoom(track, pace, lang);
    rememberLang(room.id, lang);
    navigate(withStudent(`/student/peer/${room.id}`));
  });
  const choose = (event, what) => { event.preventDefault(); setAsking(what); };

  return (
    <section className={`${card} space-y-4 border-2 !border-[#2554E8]`}>
      <div>
        <h2 className="font-display text-xl font-extrabold">{t.startTitle}</h2>
        <p className="text-sm">{t.startIntro}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <form className="space-y-3" onSubmit={(e) => choose(e, 'open')}>
          <label className="block text-sm font-bold">{t.subjects}
            <select value={track} onChange={(e) => setTrack(e.target.value)} className={field}>
              <option value="python">Python basics</option>
              <option value="web">Frontend + Backend</option>
              <option value="data">Python + SQL</option>
            </select>
          </label>
          <label className="block text-sm font-bold">{t.length}
            <select value={pace} onChange={(e) => setPace(e.target.value)} className={field}>
              {Object.entries(t.paces).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <button type="submit" className={primary}>{t.openRoom}</button>
        </form>
        <form className="space-y-3" onSubmit={(e) => choose(e, 'join')}>
          <label className="block text-sm font-bold">{t.haveCode}
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required minLength={4} maxLength={12} autoComplete="off" placeholder={t.code} className={`${field} font-mono`} />
          </label>
          <button type="submit" className={secondary}>{t.joinRoom}</button>
        </form>
      </div>
      {error && <p role="alert" className={warning}>{error}</p>}
      {asking && <Consent key={asking} lang={lang} onLang={onLang} busy={busy} onJoin={go} onCancel={() => setAsking(null)} yes={asking === 'join' ? t.joinRoom : t.openRoom} />}
    </section>
  );
}

function Consent({ lang, onLang, busy, onJoin, onCancel, yes }) {
  const t = TEXT[lang];
  const [agreed, setAgreed] = useState(false);
  const choose = (next) => { onLang(next); setAgreed(false); };
  return (
    <form className="space-y-3 rounded-xl bg-[#EBF1FF] p-4 text-sm" onSubmit={(e) => { e.preventDefault(); onJoin(); }}>
      <fieldset className="flex flex-wrap items-center gap-4">
        <legend className="mb-1 font-bold">{t.langLabel}</legend>
        {[['en', 'English'], ['hi', 'हिंदी']].map(([id, name]) => (
          <label key={id} className="flex min-h-11 items-center gap-2">
            <input type="radio" name="lang" checked={lang === id} onChange={() => choose(id)} autoFocus={lang === id} /> {name}
          </label>
        ))}
      </fieldset>
      <h4 className="font-bold">{t.consentTitle}</h4>
      <ul className="list-disc space-y-1 pl-5">{t.consent.map((line) => <li key={line}>{line}</li>)}</ul>
      <label className="flex min-h-11 items-center gap-2 font-bold">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /> {t.agree}
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={!agreed || busy} className={primary}>{yes ?? t.confirmJoin}</button>
        <button type="button" onClick={onCancel} className={secondary}>{t.cancel}</button>
      </div>
    </form>
  );
}
