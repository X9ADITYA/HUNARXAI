/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { firebaseReady, signOutFirebase } from './auth/firebase';
import { clearSession, loadSession } from './auth/session';
import {
  COMPANY_OFFERS,
  COMPETITIONS,
  DEMO_CANDIDATES,
  HIRING_SAMPLES,
  INITIAL_APPLICATIONS,
  INITIAL_MESSAGES,
  INITIAL_NOTIFICATIONS,
  INITIAL_USER,
  OPPORTUNITIES,
  TECH_BRIEFS,
  UPCOMING_EVENTS,
} from './data/platformData';
import { TRANSLATIONS } from './data/translations';
import { Sidebar } from './components/Sidebar';
import { TopWorkspaceBar } from './components/TopWorkspaceBar';
import { ExploreFeed } from './components/ExploreFeed';
import { LearningModulesView } from './components/LearningModulesView';
const CompanyBlindBoardView = lazy(() =>
  import('./components/CompanyBlindBoardView').then((module) => ({
    default: module.CompanyBlindBoardView,
  }))
);
const CompanyConfigView = lazy(() =>
  import('./components/CompanyBlindBoardView').then((module) => ({
    default: module.CompanyConfigView,
  }))
);
const ReviewerQueueView = lazy(() =>
  import('./components/ReviewerQueueView').then((module) => ({
    default: module.ReviewerQueueView,
  }))
);
import {
  CompetitionsView,
  HiringSamplesView,
  JobsOrInternshipsView,
  TechBriefsView,
} from './components/CategoryViews';
import {
  ApplicationsView,
  DashboardView,
  MessagesView,
  ResumeProfileView,
  SavedView,
  SettingsView,
} from './components/SecondaryViews';
import {
  AuthModal,
  BriefDrawer,
  EventDrawer,
  OfferDrawer,
  OpportunityDrawer,
} from './components/DetailDrawers';

const TestsPage = lazy(() => import('./tests/TestsPage'));
const StudentJobs = lazy(() => import('./hiring/StudentJobs'));
const PeerSessions = lazy(() => import('./peer/PeerSessions'));

// Menu entries with an address of their own. The two old ids can still be in saved notifications.
const PAGES = {
  tests: '/student/tests',
  jobs: '/student/jobs',
  'entry-test': '/student/tests',
  'final-lab': '/student/tests',
};

// What those addresses show beside the menu. A running test is not here: it takes the whole window.
const SHOWN = {
  '/student/tests': { menu: 'tests', Page: TestsPage },
  '/student/jobs': { menu: 'jobs', Page: StudentJobs },
  '/student/peer': { menu: 'tests', Page: PeerSessions },
};

function loadStored(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [darkMode, setDarkMode] = useState(() =>
    loadStored('benchwork_v2_dark', false)
  );
  const [lang, setLang] = useState(() => loadStored('benchwork_v2_lang', 'en'));
  const [workspaceRole, setWorkspaceRole] = useState('student'); // student | company | reviewer
  const [activeView, setActiveView] = useState('explore');
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const navigate = useNavigate();
  const { pathname } = useLocation();
  const shown = SHOWN[pathname.replace(/\/+$/, '')];
  const menuView = shown?.menu ?? activeView;
  const menuRole = shown ? 'student' : workspaceRole;
  const leavePage = () => { if (shown) navigate('/student'); };
  const [session, setSession] = useState(() => loadSession());
  const [demoSignedIn, setIsSignedIn] = useState(() =>
    loadStored('benchwork_v2_signed_in', true)
  );
  const [demoUser, setUser] = useState(() =>
    loadStored('benchwork_v2_user', INITIAL_USER)
  );
  // With Firebase set up, the real session decides who is signed in.
  const isSignedIn = firebaseReady || session ? Boolean(session) : demoSignedIn;
  const user = session
    ? { ...demoUser, name: session.user.name || session.user.candidateCode || session.user.type, blindId: session.user.candidateCode ?? '—' }
    : demoUser;
  const openAuth = () => (firebaseReady ? navigate('/login') : setAuthModalOpen(true));
  const signOut = () => {
    clearSession();
    setSession(null);
    setIsSignedIn(false);
    signOutFirebase().catch(() => {});
    showToast('Signed out');
  };
  const [savedIds, setSavedIds] = useState(() =>
    loadStored('benchwork_v2_saved', ['job-1', 'smp-1', 'tb-1'])
  );
  const [rsvpEventIds, setRsvpEventIds] = useState(() =>
    loadStored('benchwork_v2_rsvps', ['evt-1'])
  );
  const [registeredCompIds, setRegisteredCompIds] = useState(() =>
    loadStored('benchwork_v2_comps', ['cmp-1'])
  );
  const [applications, setApplications] = useState(() =>
    loadStored('benchwork_v2_apps', INITIAL_APPLICATIONS)
  );
  const [notifications, setNotifications] = useState(() =>
    loadStored('benchwork_v2_notifs', INITIAL_NOTIFICATIONS)
  );
  const [threads, setThreads] = useState(() =>
    loadStored('benchwork_v2_messages', INITIAL_MESSAGES)
  );
  const [acceptedIds, setAcceptedIds] = useState(() =>
    loadStored('benchwork_v2_accepted_calls', [])
  );

  const [selectedOpp, setSelectedOpp] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [selectedOffer, setSelectedOffer] = useState(null);
  const [selectedBrief, setSelectedBrief] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const t = TRANSLATIONS[lang] ?? TRANSLATIONS.en;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('benchwork_v2_dark', JSON.stringify(darkMode));
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem('benchwork_v2_lang', JSON.stringify(lang));
  }, [lang]);
  useEffect(() => {
    localStorage.setItem('benchwork_v2_signed_in', JSON.stringify(demoSignedIn));
  }, [demoSignedIn]);
  useEffect(() => {
    localStorage.setItem('benchwork_v2_user', JSON.stringify(demoUser));
  }, [demoUser]);
  useEffect(() => {
    localStorage.setItem('benchwork_v2_saved', JSON.stringify(savedIds));
  }, [savedIds]);
  useEffect(() => {
    localStorage.setItem('benchwork_v2_rsvps', JSON.stringify(rsvpEventIds));
  }, [rsvpEventIds]);
  useEffect(() => {
    localStorage.setItem('benchwork_v2_comps', JSON.stringify(registeredCompIds));
  }, [registeredCompIds]);
  useEffect(() => {
    localStorage.setItem('benchwork_v2_apps', JSON.stringify(applications));
  }, [applications]);
  useEffect(() => {
    localStorage.setItem('benchwork_v2_notifs', JSON.stringify(notifications));
  }, [notifications]);
  useEffect(() => {
    localStorage.setItem('benchwork_v2_messages', JSON.stringify(threads));
  }, [threads]);
  useEffect(() => {
    localStorage.setItem('benchwork_v2_accepted_calls', JSON.stringify(acceptedIds));
  }, [acceptedIds]);

  useEffect(() => {
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        setSelectedOpp(null);
        setSelectedEvent(null);
        setSelectedOffer(null);
        setSelectedBrief(null);
        setAuthModalOpen(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  };

  const handleSwitchWorkspaceRole = (role) => {
    leavePage();
    setWorkspaceRole(role);
    if (role === 'company') {
      setActiveView('company-board');
      showToast('Switched to Company Blind Shortlist View');
    } else if (role === 'reviewer') {
      setActiveView('reviewer-queue');
      showToast('Switched to Human Reviewer Queue');
    } else {
      setActiveView('explore');
      setActiveCategory('all');
      showToast('Switched to Student View');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCategory = (cat) => {
    leavePage();
    setWorkspaceRole('student');
    setActiveView('explore');
    setActiveCategory(cat);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectView = (view) => {
    window.scrollTo({ top: 0 });
    if (PAGES[view]) return navigate(PAGES[view]);
    if (shown) {
      setWorkspaceRole('student');
      leavePage();
    }
    setActiveView(view);
    if (view === 'explore') setActiveCategory('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleSave = (id) => {
    setSavedIds((prev) => {
      const exists = prev.includes(id);
      showToast(exists ? 'Removed from saved items' : 'Saved for later');
      return exists ? prev.filter((item) => item !== id) : [...prev, id];
    });
  };

  const handleToggleRsvp = (id) => {
    setRsvpEventIds((prev) => {
      const exists = prev.includes(id);
      showToast(exists ? 'Event RSVP cancelled' : 'RSVP confirmed!');
      return exists ? prev.filter((item) => item !== id) : [...prev, id];
    });
  };

  const handleToggleCompRegister = (id) => {
    setRegisteredCompIds((prev) => {
      const exists = prev.includes(id);
      showToast(exists ? 'Challenge registration withdrawn' : 'Registered for challenge!');
      return exists ? prev.filter((item) => item !== id) : [...prev, id];
    });
  };

  const handleApply = (opportunityId, note) => {
    if (applications.some((a) => a.opportunityId === opportunityId)) return;
    const opp = OPPORTUNITIES.find((o) => o.id === opportunityId);
    const today = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
    setApplications((prev) => [
      {
        opportunityId,
        blindId: user.blindId,
        status: opp?.entryTestEnabled ? 'Test Pending' : 'Applied',
        appliedDate: today,
        nextStep: opp?.entryTestEnabled
          ? 'Take the skill test to unlock review'
          : 'No test first — awaiting a real task',
        note: note.trim() || undefined,
      },
      ...prev,
    ]);
    if (opp) {
      setNotifications((prev) => [
        {
          id: `n-${Date.now()}`,
          title: `Applied blindly as ${user.blindId} to ${opp.company}`,
          detail: 'Your name, college & links remain hidden until interview accept.',
          time: 'Just now',
          read: false,
          targetView: 'applications',
        },
        ...prev,
      ]);
      showToast(`Applied blindly as ID ${user.blindId}!`);
    }
  };

  const handleAcceptInterviewCall = (blindId) => {
    setAcceptedIds((prev) => (prev.includes(blindId) ? prev : [...prev, blindId]));
    showToast(`Interview call accepted! Identity unlocked for ${blindId}.`);
  };

  const handleWithdrawApp = (opportunityId) => {
    setApplications((prev) => prev.filter((a) => a.opportunityId !== opportunityId));
    showToast('Application withdrawn');
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleOpenNotification = (item) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
    );
    handleSelectView(item.targetView);
  };

  const handleSelectThread = (id) => {
    setThreads((prev) =>
      prev.map((t) => (t.id === id ? { ...t, unread: false } : t))
    );
  };

  const handleSendMessage = (threadId, text) => {
    const now = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              messages: [
                ...t.messages,
                { id: `m-${Date.now()}`, author: 'user', text, time: `Today · ${now}` },
              ],
            }
          : t
      )
    );
  };

  const handleAuthSubmit = (email, name) => {
    setUser((prev) => ({ ...prev, email, ...(name ? { name } : {}) }));
    setIsSignedIn(true);
    showToast(name ? `Welcome, ${name.split(' ')[0]}!` : 'Signed in successfully');
  };

  const appliedIds = applications.map((a) => a.opportunityId);
  const unreadMessages = threads.filter((t) => t.unread).length;

  const renderMainContent = () => {
    if (shown) {
      return (
        <Suspense fallback={<div className="p-8 text-center" role="status">Loading…</div>}>
          <shown.Page key={`${pathname} ${lang}`} inApp lang={lang} />
        </Suspense>
      );
    }
    if (activeView === 'learning') {
      return <LearningModulesView lang={lang} />;
    }
    if (activeView === 'company-board') {
      return (
        <Suspense fallback={<div className="p-8 text-center" role="status">Loading…</div>}>
          <CompanyBlindBoardView
            candidates={DEMO_CANDIDATES}
            acceptedIds={acceptedIds}
            onCallCandidate={(id) => showToast(`Interview call sent to Blind ID ${id} (identity still hidden until student accepts)`)}
            onGoReviewer={() => {
              setWorkspaceRole('reviewer');
              handleSelectView('reviewer-queue');
            }}
          />
        </Suspense>
      );
    }
    if (activeView === 'company-config') {
      return (
        <Suspense fallback={<div className="p-8 text-center" role="status">Loading…</div>}>
          <CompanyConfigView onShowToast={showToast} />
        </Suspense>
      );
    }
    if (activeView === 'reviewer-queue') {
      return (
        <Suspense fallback={<div className="p-8 text-center" role="status">Loading…</div>}>
          <ReviewerQueueView
            flaggedCandidate={DEMO_CANDIDATES.find((c) => c.id === 'C-117')}
            onShowToast={showToast}
          />
        </Suspense>
      );
    }
    if (activeView === 'dashboard') {
      return (
        <DashboardView
          user={user}
          applications={applications}
          opportunities={OPPORTUNITIES}
          savedIds={savedIds}
          onSelectView={handleSelectView}
          onOpenOpportunity={setSelectedOpp}
        />
      );
    }
    if (activeView === 'applications') {
      return (
        <ApplicationsView
          applications={applications}
          opportunities={OPPORTUNITIES}
          acceptedIds={acceptedIds}
          onAcceptInterviewCall={handleAcceptInterviewCall}
          onWithdraw={handleWithdrawApp}
          onOpenOpportunity={setSelectedOpp}
        />
      );
    }
    if (activeView === 'saved') {
      return (
        <SavedView
          savedIds={savedIds}
          opportunities={OPPORTUNITIES}
          samples={HIRING_SAMPLES}
          briefs={TECH_BRIEFS}
          onToggleSave={handleToggleSave}
          onOpenOpportunity={setSelectedOpp}
          onOpenBrief={setSelectedBrief}
        />
      );
    }
    if (activeView === 'resume') {
      return (
        <ResumeProfileView
          user={user}
          onUpdateUser={(patch) => setUser((prev) => ({ ...prev, ...patch }))}
        />
      );
    }
    if (activeView === 'messages') {
      return (
        <MessagesView
          threads={threads}
          onSelectThread={handleSelectThread}
          onSendMessage={handleSendMessage}
        />
      );
    }
    if (activeView === 'settings') {
      return (
        <SettingsView
          user={user}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((prev) => !prev)}
          onUpdateUser={(patch) => setUser((prev) => ({ ...prev, ...patch }))}
          isSignedIn={isSignedIn}
          onOpenAuth={openAuth}
          onSignOut={signOut}
        />
      );
    }

    if (activeCategory === 'jobs') {
      return (
        <JobsOrInternshipsView
          kind="job"
          lang={lang}
          t={t}
          opportunities={OPPORTUNITIES}
          searchQuery={searchQuery}
          savedIds={savedIds}
          appliedIds={appliedIds}
          onToggleSave={handleToggleSave}
          onOpenOpportunity={setSelectedOpp}
        />
      );
    }
    if (activeCategory === 'internships') {
      return (
        <JobsOrInternshipsView
          kind="internship"
          lang={lang}
          t={t}
          opportunities={OPPORTUNITIES}
          searchQuery={searchQuery}
          savedIds={savedIds}
          appliedIds={appliedIds}
          onToggleSave={handleToggleSave}
          onOpenOpportunity={setSelectedOpp}
        />
      );
    }
    if (activeCategory === 'competitions') {
      return (
        <CompetitionsView
          competitions={COMPETITIONS}
          searchQuery={searchQuery}
          registeredIds={registeredCompIds}
          onToggleRegister={handleToggleCompRegister}
        />
      );
    }
    if (activeCategory === 'samples') {
      return (
        <HiringSamplesView
          samples={HIRING_SAMPLES}
          searchQuery={searchQuery}
          savedIds={savedIds}
          onToggleSave={handleToggleSave}
        />
      );
    }
    if (activeCategory === 'tech') {
      return (
        <TechBriefsView
          briefs={TECH_BRIEFS}
          searchQuery={searchQuery}
          savedIds={savedIds}
          onToggleSave={handleToggleSave}
          onOpenBrief={setSelectedBrief}
        />
      );
    }

    return (
      <ExploreFeed
        events={UPCOMING_EVENTS}
        offers={COMPANY_OFFERS}
        opportunities={OPPORTUNITIES}
        competitions={COMPETITIONS}
        briefs={TECH_BRIEFS}
        applications={applications}
        t={t}
        lang={lang}
        searchQuery={searchQuery}
        savedIds={savedIds}
        appliedIds={appliedIds}
        rsvpEventIds={rsvpEventIds}
        onToggleSave={handleToggleSave}
        onToggleRsvp={handleToggleRsvp}
        onOpenOpportunity={setSelectedOpp}
        onOpenEvent={setSelectedEvent}
        onOpenOffer={setSelectedOffer}
        onOpenBrief={setSelectedBrief}
        onSelectCategory={handleSelectCategory}
        onSelectView={handleSelectView}
        onFilterByCompany={(company) => setSearchQuery(company)}
        onClearSearch={() => setSearchQuery('')}
      />
    );
  };

  return (
    <div className="min-h-screen bg-[#F4F7FF] text-[#1B2559] dark:bg-[#0D1429] dark:text-[#E8EDFF]">
      <Sidebar
        activeView={menuView}
        onSelectView={handleSelectView}
        workspaceRole={menuRole}
        t={t}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((prev) => !prev)}
        user={user}
        isSignedIn={isSignedIn}
        onOpenAuth={openAuth}
        savedCount={savedIds.length}
        applicationCount={applications.length}
        unreadMessages={unreadMessages}
        pendingFlagsCount={3}
      />

      <div className="pl-[64px] md:pl-[244px] flex flex-col min-h-screen min-w-0 transition-[padding] duration-200">
        <TopWorkspaceBar
          activeView={menuView}
          activeCategory={activeCategory}
          workspaceRole={menuRole}
          onSwitchWorkspaceRole={handleSwitchWorkspaceRole}
          lang={lang}
          onToggleLang={() => {
            setLang((prev) => {
              const next = prev === 'en' ? 'hi' : 'en';
              showToast(next === 'hi' ? 'भाषा बदली गई: हिंदी' : 'Language switched: English');
              return next;
            });
          }}
          t={t}
          onSelectCategory={handleSelectCategory}
          onSelectView={handleSelectView}
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            if (menuView !== 'explore' && q.trim()) {
              leavePage();
              setActiveView('explore');
            }
          }}
          notifications={notifications}
          onMarkAllRead={handleMarkAllRead}
          onOpenNotification={handleOpenNotification}
          isSignedIn={isSignedIn}
          user={user}
          onOpenAuth={openAuth}
          onSignOut={signOut}
        />

        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-8 lg:px-10 pt-6 sm:pt-8">
          {renderMainContent()}
        </main>

        <footer className="border-t border-[#DDE5FA] dark:border-[#24325B] bg-white dark:bg-[#111A33] mt-auto">
          <div className="max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-10 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-semibold text-[#5C6994] dark:text-[#96A7DA]">
            <p>
              <strong className="text-[#1B2559] dark:text-white">HunarX · Proof Over Pedigree</strong> — FH-4 (GDG DIT × Incursion 2027 · The Painsparc Company)
            </p>
            <div className="flex flex-wrap items-center gap-5">
              <button type="button" onClick={() => handleSelectView('tests')} className="hover:text-[#2554E8]">
                Tests
              </button>
              <button type="button" onClick={() => handleSelectView('jobs')} className="hover:text-[#2554E8]">
                Jobs
              </button>
              <button type="button" onClick={() => handleSelectView('learning')} className="hover:text-[#2554E8]">
                Learn Free
              </button>
              <button type="button" onClick={() => handleSwitchWorkspaceRole('company')} className="hover:text-[#0EA874]">
                Company View
              </button>
              <button type="button" onClick={() => handleSwitchWorkspaceRole('reviewer')} className="hover:text-[#F96432]">
                Reviewer
              </button>
            </div>
          </div>
        </footer>
      </div>

      <OpportunityDrawer
        opportunity={selectedOpp}
        isSaved={selectedOpp ? savedIds.includes(selectedOpp.id) : false}
        isApplied={selectedOpp ? appliedIds.includes(selectedOpp.id) : false}
        onClose={() => setSelectedOpp(null)}
        onToggleSave={handleToggleSave}
        onApply={handleApply}
      />
      <EventDrawer
        event={selectedEvent}
        going={selectedEvent ? rsvpEventIds.includes(selectedEvent.id) : false}
        onClose={() => setSelectedEvent(null)}
        onToggleRsvp={handleToggleRsvp}
      />
      <OfferDrawer
        offer={selectedOffer}
        onClose={() => setSelectedOffer(null)}
        onViewCompanyRoles={(companyName) => {
          setWorkspaceRole('student');
          setActiveView('explore');
          setActiveCategory('all');
          setSearchQuery(companyName);
          window.setTimeout(() => {
            document.getElementById('jobs-feed-section')?.scrollIntoView({ behavior: 'smooth' });
          }, 80);
        }}
      />
      <BriefDrawer brief={selectedBrief} onClose={() => setSelectedBrief(null)} />
      <AuthModal
        open={authModalOpen}
        defaultEmail={user.email}
        onClose={() => setAuthModalOpen(false)}
        onSubmit={handleAuthSubmit}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-5 py-3 rounded-xl bg-[#1B2559] text-white text-xs font-bold shadow-[0_10px_28px_-6px_rgba(27,37,89,0.5)] border border-[#2554E8]/40"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
