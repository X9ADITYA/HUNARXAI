import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { primary, secondary, useAction } from '../hiring/common';
import { actingAs, demoToken, peerApi, studentToken } from './api';
import { TEXT } from './text';

export const warning = 'text-sm font-bold text-[#D94618]';
export const link = 'font-bold text-[#2554E8] underline';

/** The job this test is taken for, when the student came from a job's list of tests. */
export const jobOf = () => new URLSearchParams(window.location.search).get('job') ?? '';

/** Keeps `?job=`, and in development `?as=`, on links between the student pages. */
export function withStudent(path) {
  const kept = new URLSearchParams(Object.entries({ as: actingAs(), job: jobOf() }).filter(([, value]) => value));
  return kept.size ? `${path}?${kept}` : path;
}

const langKey = (id) => `hunarx_peer_lang_${id}${actingAs()}`;
export const rememberLang = (id, lang) => localStorage.setItem(langKey(id), lang);

export function storedLang(id) {
  try {
    const lang = (id && localStorage.getItem(langKey(id))) || JSON.parse(localStorage.getItem('benchwork_v2_lang'));
    return lang === 'hi' ? 'hi' : 'en';
  } catch { return 'en'; }
}

/** The server's time, renewed four times a second. */
export function useServerNow(offset) {
  const [local, setLocal] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setLocal(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  return local + offset;
}

/** Page frame that shows `children(api)` once a student is signed in. `quiet` hides the links during a test, `inApp` says the menu is beside it. */
export default function PeerShell({ lang, onLang, wide, quiet, inApp, children }) {
  const Frame = inApp ? 'div' : 'main';
  const t = TEXT[lang];
  const [api, setApi] = useState(null);
  const [asked, setAsked] = useState(false);
  const { busy, error, run } = useAction();
  const signIn = useCallback((getToken) => run(async () => {
    const token = await getToken();
    setApi(token && peerApi(token));
    setAsked(true);
  }), [run]);
  useEffect(() => { signIn(studentToken); }, [signIn]);

  return (
    <Frame lang={lang} className={`mx-auto space-y-4 ${inApp ? 'max-w-5xl pb-10' : `px-4 py-6 ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-extrabold sm:text-2xl">{t.title}</h1>
        <div className="flex items-center gap-4 text-sm font-bold">
          {onLang && <button type="button" lang={lang === 'en' ? 'hi' : 'en'} className="min-h-11 underline" onClick={() => onLang(lang === 'en' ? 'hi' : 'en')}>{t.otherLang}</button>}
          {!quiet && <Link to="/student/tests" className="underline">{t.back}</Link>}
        </div>
      </div>
      {error && <p role="alert" className={warning}>{error}</p>}
      {api ? children(api) : !asked && !error ? <p role="status">{t.loading}</p> : (
        <div className="space-y-3">
          <p>{t.needStudent}</p>
          <Link to="/login" className={`${primary} inline-flex items-center`}>{t.signIn}</Link>
          <button type="button" disabled={busy} onClick={() => signIn(() => demoToken('student-a'))} className={`${secondary} ml-2`}>{t.useDemo}</button>
        </div>
      )}
    </Frame>
  );
}
