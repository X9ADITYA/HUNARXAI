/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { firebaseReady, signOutFirebase } from './auth/firebase';
import { clearSession, loadSession } from './auth/session';
import { Sidebar } from './components/Sidebar';
import { TopWorkspaceBar } from './components/TopWorkspaceBar';
import { TRANSLATIONS } from './data/translations';

// The pages beside the menu; AppRoutes lists the same addresses. A running test is not here: it takes the whole window.
const PAGES = {
  '/student': lazy(() => import('./components/HomePage')),
  '/student/tests': lazy(() => import('./tests/TestsPage')),
  '/student/jobs': lazy(() => import('./hiring/StudentJobs')),
  '/student/applications': lazy(() => import('./hiring/StudentApplications')),
  '/student/learn': lazy(() => import('./components/LearningPage')),
  '/student/profile': lazy(() => import('./hiring/ProfilePage')),
  '/student/peer': lazy(() => import('./peer/PeerSessions')),
};
const MENU = { '/student/peer': '/student/tests' }; // which entry is open, when it has another address

function loadStored(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const path = useLocation().pathname.replace(/\/+$/, '');
  const navigate = useNavigate();
  const Page = PAGES[path];
  const [darkMode, setDarkMode] = useState(() => loadStored('benchwork_v2_dark', false) === true);
  const [lang, setLang] = useState(() => (loadStored('benchwork_v2_lang', 'en') === 'hi' ? 'hi' : 'en'));
  const [session, setSession] = useState(() => loadSession());
  const t = TRANSLATIONS[lang];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('benchwork_v2_dark', JSON.stringify(darkMode));
  }, [darkMode]);
  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem('benchwork_v2_lang', JSON.stringify(lang));
  }, [lang]);
  useEffect(() => { window.scrollTo(0, 0); }, [path]);

  const signOut = () => {
    clearSession();
    setSession(null);
    signOutFirebase().catch(() => {});
    if (firebaseReady) navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#F4F7FF] text-[#1B2559] dark:bg-[#0D1429] dark:text-[#E8EDFF]">
      <Sidebar current={MENU[path] ?? path} t={t} darkMode={darkMode} onToggleTheme={() => setDarkMode(!darkMode)} user={session?.user} />
      <div className="flex min-h-screen min-w-0 flex-col pl-[64px] md:pl-[244px]">
        <TopWorkspaceBar t={t} onToggleLang={() => setLang(lang === 'en' ? 'hi' : 'en')} user={session?.user} onSignOut={signOut} />
        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 pt-6 sm:px-8 sm:pt-8 lg:px-10">
          <Suspense fallback={<div className="p-8 text-center" role="status">Loading…</div>}>
            <Page key={`${path} ${lang} ${session?.token ?? ''}`} inApp lang={lang} t={t} session={session} />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
