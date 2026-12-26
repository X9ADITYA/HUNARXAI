// Development only: one person tries the whole test alone, as both demo students, with no waiting.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { card, field, primary, request, secondary, useAction } from '../hiring/common';
import LiveCall from './LiveCall';
import { Report } from './PeerRoom';
import { link, warning } from './PeerShell';
import { peerApi } from './api';
import { canRunTest } from './recorder';
import { CAMERA, enterRoom } from './room';
import { TEXT } from './text';

const STUDENTS = ['student-a', 'student-b'];
const START_IN_MS = 5000; // joining is only possible before the start
const tokenOf = async (userId) => (await request('', '/api/auth/demo-login', { userId })).token;

export default function QuickTry() {
  const [track, setTrack] = useState('web');
  const [lang, setLang] = useState('en');
  const [test, setTest] = useState(null); // { id, apis, rooms }
  const [views, setViews] = useState([null, null]);
  const [me, setMe] = useState(0); // whose screen is shown and whose microphone is on
  const { busy, error, run } = useAction();
  const rooms = useRef([]);
  useEffect(() => () => rooms.current.forEach((room) => room.leave()), []);

  const start = () => run(async () => {
    if (!canRunTest()) throw new Error(TEXT.en.badBrowser);
    const mic = (await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .catch(() => { throw new Error(TEXT.en.micBlocked); })).getAudioTracks()[0];
    const camera = (await navigator.mediaDevices.getUserMedia({ video: CAMERA }).catch(() => null))?.getVideoTracks()[0] ?? null;
    try {
      const [reviewer, ...students] = await Promise.all(['reviewer-1', ...STUDENTS].map(tokenOf));
      const apis = students.map(peerApi);
      const { serverNow } = await apis[0].sessions();
      const { id } = await request(reviewer, '/api/peer/sessions', {
        track, pace: 'quick', startsAt: new Date(Date.parse(serverNow) + START_IN_MS).toISOString(),
      });
      await Promise.all(apis.map((api) => api.join(id, lang)));
      rooms.current = apis.map((api, n) => enterRoom({
        api, sessionId: id,
        media: n ? { mic: mic.clone(), camera: camera?.clone() ?? null } : { mic, camera },
        onChange: (view) => setViews((old) => old.map((v, i) => (i === n ? view : v))),
      }));
      setTest({ id, apis });
    } catch (problem) {
      [mic, camera].forEach((track_) => track_?.stop());
      throw problem;
    }
  });

  // Each step opens as the student who speaks first: the teacher, or the one with doubts.
  const phase = views[0]?.room?.phase;
  const step = phase?.index;
  useEffect(() => {
    if (step === undefined) return;
    setMe(phase.kind === 'teach' ? Number(!phase.youTeach) : phase.kind === 'doubts' ? Number(phase.youTeach) : 0);
  }, [step]);

  // One microphone for two students, so only the chosen one is heard and recorded.
  useEffect(() => {
    if (test) rooms.current.forEach((room, n) => room.setMuted(n !== me));
  }, [me, test]);

  const live = views.every((view) => view?.room?.status === 'live');
  const failed = views.some((view) => view?.room?.status === 'not_matched');
  const over = views.every((view) => view?.room?.status === 'finished');

  return (
    <main lang={lang} className={`mx-auto space-y-4 px-4 py-6 ${live ? 'max-w-6xl' : 'max-w-3xl'}`}>
      <h1 className="font-display text-xl font-extrabold sm:text-2xl">Try the group discussion alone</h1>
      {error && <p role="alert" className={warning}>{error}</p>}

      {!test && (
        <section className={`${card} space-y-3`}>
          <p>You play both students, on this one page. It starts as soon as you press the button and takes about 4 minutes.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-bold">Subjects
              <select value={track} onChange={(e) => setTrack(e.target.value)} className={field}>
                <option value="web">Frontend + Backend</option>
                <option value="data">Python + SQL</option>
              </select>
            </label>
            <label className="text-sm font-bold">Language
              <select value={lang} onChange={(e) => setLang(e.target.value)} className={field}>
                <option value="en">English</option>
                <option value="hi">हिंदी</option>
              </select>
            </label>
          </div>
          <p className="text-sm">Your voice and camera are recorded and saved on the server. Your voice is sent to Sarvam AI (or Google) to be understood and marked.</p>
          <button type="button" disabled={busy} onClick={start} className={primary}>{busy ? 'Starting…' : 'I agree, start now'}</button>
        </section>
      )}

      {test && !live && !over && !failed && <p role="status" className="font-bold">Starting in a few seconds…</p>}

      {live && (
        <>
          <div role="group" aria-label="Who you are now" className="flex flex-wrap items-center gap-2 rounded-xl bg-[#FFF4D6] p-3 text-[#1B2559]">
            <b>You are now:</b>
            {[0, 1].map((n) => (
              <button key={n} type="button" aria-pressed={me === n} onClick={() => setMe(n)} className={me === n ? primary : `${secondary} bg-white`}>Student {n + 1}</button>
            ))}
            <span className="text-sm">Only this student is heard. Press the other one to speak for them.</span>
          </div>
          <LiveCall key={me} view={views[me]} control={rooms.current[me]} lang={lang} noSound />
        </>
      )}

      {failed && <p role="alert" className={warning}>The two students were not paired. Reload the page and try again.</p>}
      {over && views.map((view, n) => (
        <section key={STUDENTS[n]} className="space-y-3">
          <h2 className="font-display text-xl font-extrabold">Student {n + 1}</h2>
          {view.done ? <Report api={test.apis[n]} sessionId={test.id} lang={lang} /> : <p role="status">{TEXT[lang].savingLast}</p>}
        </section>
      ))}
      {over && <button type="button" onClick={() => window.location.reload()} className={primary}>Try again</button>}
      {!live && <Link to="/student/peer" className={`${link} block`}>See all sessions</Link>}
    </main>
  );
}
