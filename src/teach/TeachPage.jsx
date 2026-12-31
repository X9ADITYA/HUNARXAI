// Teach the AI: the student explains code by voice, typing and highlighting, and the AI asks doubts.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RolePage, card, field, primary, secondary, useAction } from '../hiring/common';
import NextInJob from '../tests/NextInJob';
import { teachApi } from './api';
import Report from './Report';
import Workspace from './Workspace';

export default function TeachPage() {
  return (
    <main className="px-4 py-4">
      <RolePage role="student" demoUser="student-a" title="Teach the AI" inApp>
        {(call) => <Teach call={call} />}
      </RolePage>
    </main>
  );
}

function Teach({ call }) {
  const api = useMemo(() => teachApi(call), [call]);
  const [live, setLive] = useState(null); // { session, topic, stream }
  const [params, setParams] = useSearchParams();
  const [shown, setShown] = useState(params.get('report')); // session id whose report is open

  // The camera is released when the lesson ends or the page is left.
  useEffect(() => () => live?.stream.getTracks().forEach((track) => track.stop()), [live]);

  const done = useCallback((id) => { setLive(null); setShown(id); }, []);
  if (live) return <Workspace api={api} {...live} onDone={done} />;
  const job = params.get('job');
  const back = () => { setShown(null); setParams(job ? { job } : {}, { replace: true }); };
  if (shown) return <div className="space-y-4">{job && <NextInJob jobId={job} />}<Report api={api} id={shown} onBack={back} /></div>;
  return <Pick api={api} wanted={params.get('topic')} onStart={setLive} onShow={setShown} />;
}

const STATUS = { open: 'Not finished', processing: 'Report is being written', ready: 'Report ready', failed: 'Saved, no report' };
const dateText = (iso) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

function Pick({ api, wanted, onStart, onShow }) {
  const [data, setData] = useState(null);
  const [topicId, setTopicId] = useState(wanted ?? '');
  const [lang, setLang] = useState('en');
  const [consent, setConsent] = useState(false);
  const { busy, error, run } = useAction();
  const load = useCallback(() => run(async () => {
    const [topics, past] = await Promise.all([api.topics(), api.past()]);
    setData({ topics, past });
  }), [api, run]);
  useEffect(() => { load(); }, [load]);

  const start = () => run(async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('This browser cannot record. Use a recent Chrome or Edge.');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, frameRate: 15 }, audio: true });
    } catch {
      throw new Error('Allow the camera and microphone, then press Start again.');
    }
    try {
      const session = await api.start(topicId, lang);
      const topic = data.topics.find((t) => t.id === topicId);
      onStart({ session, topic, stream });
    } catch (problem) {
      stream.getTracks().forEach((track) => track.stop());
      throw problem;
    }
  });

  const problem = error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>;
  return (
    <div className="space-y-4">
      <p>Explain a piece of code as if you are the teacher. The AI is your student. After each of the three steps it asks a doubt aloud, and you record your answer. <Link to="/student/tests" className="font-bold text-[#2554E8] underline">Back to Tests</Link></p>
      {!data && !error && <p role="status">Loading…</p>}
      {data && (
        <div className={`${card} space-y-3`}>
          <fieldset>
            <legend className="font-extrabold">Pick a topic</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {data.topics.map((topic) => (
                <label key={topic.id} className={`flex cursor-pointer gap-2 rounded-xl border p-3 ${topicId === topic.id ? 'border-[#2554E8] bg-[#EEF3FF]' : 'border-[#DDE5FA]'}`}>
                  <input type="radio" name="topic" checked={topicId === topic.id} onChange={() => setTopicId(topic.id)} />
                  <span><b className="block">{topic.title}</b><span className="text-sm">{topic.language === 'python' ? 'Python' : 'JavaScript'}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block max-w-xs text-sm font-bold">I will explain in
            <select value={lang} onChange={(e) => setLang(e.target.value)} className={field}>
              <option value="en">English</option>
              <option value="hi">Hinglish</option>
            </select>
          </label>
          <label className="flex gap-2 text-sm">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            I agree that my camera, voice, typing, notes, mouse and highlights are recorded, saved and sent to an AI, which asks the doubts and writes my report. It does not change any test score. A finished lesson gives the Teach the AI badge if I explain every step.
          </label>
          <button type="button" className={primary} disabled={busy || !data.topics.some((topic) => topic.id === topicId) || !consent} onClick={start}>{busy ? 'Please wait…' : 'Start teaching'}</button>
        </div>
      )}
      {problem}
      {error && !data && <button type="button" className={secondary} onClick={load}>Try again</button>}
      {data?.past.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-display text-xl font-extrabold">Past sessions</h2>
          {data.past.map((item) => (
            <button key={item.id} type="button" onClick={() => onShow(item.id)} className={`${card} flex w-full items-center justify-between gap-2 text-left`}>
              <span><b className="block">{item.title}</b><span className="text-sm">{dateText(item.takenAt)} · {STATUS[item.status] ?? item.status}</span></span>
              {item.score !== null && item.score !== undefined && <b className="font-display text-2xl font-extrabold">{item.score}%</b>}
            </button>
          ))}
        </section>
      )}
    </div>
  );
}
