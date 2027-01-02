import React, { Component, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { firebaseReady } from '../auth/firebase';
import { detour } from '../auth/gate';
import { loadSession } from '../auth/session';

const ExistingStudentApp = lazy(() => import('../App.jsx'));
const RoutePlaceholder = lazy(() => import('./RoutePlaceholder.jsx'));
const LoginPage = lazy(() => import('../auth/LoginPage.jsx'));
const LiveTestPage = lazy(() => import('../test-lab/LiveTestPage.jsx'));
const EmployerPage = lazy(() => import('../hiring/EmployerPage.jsx'));
const ReviewerPage = lazy(() => import('../hiring/ReviewerPage.jsx'));
const PeerRoom = lazy(() => import('../peer/PeerRoom.jsx'));
const QuickTry = import.meta.env.DEV ? lazy(() => import('../peer/QuickTry.jsx')) : null;
const ReviewerPeer = lazy(() => import('../peer/ReviewerPeer.jsx'));
const AdminPage = lazy(() => import('../admin/AdminPage.jsx'));
const TeachPage = lazy(() => import('../teach/TeachPage.jsx'));

class RouteErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error('A route failed to render:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="mx-auto max-w-xl px-4 py-16 text-center" role="alert">
          <h1 className="font-display text-2xl font-extrabold">This page had a problem</h1>
          <p className="mt-2 text-sm">Your saved work has not been cleared.</p>
          <button
            type="button"
            className="mt-5 min-h-11 rounded-xl bg-[#2554E8] px-5 font-bold text-white"
            onClick={() => this.setState({ hasError: false })}
          >
            Try again
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}

function RouteFrame({ children }) {
  const { pathname } = useLocation();
  return <RouteErrorBoundary key={pathname}>{children}</RouteErrorBoundary>;
}

/** Login first. Checked when the address changes, never in the middle of a test. */
function Gate({ children }) {
  const { pathname, search } = useLocation();
  const instead = useMemo(() => (firebaseReady ? detour(pathname, search, loadSession()) : null), [pathname]);
  return instead ? <Navigate to={instead} replace /> : children;
}

function pageElement(title, ComponentToRender = RoutePlaceholder, props = {}, Frame = RouteFrame) {
  return (
    <Frame>
      <Suspense fallback={<div className="p-8 text-center" role="status">Loading…</div>}>
        <ComponentToRender title={title} {...props} />
      </Suspense>
    </Frame>
  );
}

const pathTitles = [
  ['/login', 'Login'],
  ['/student', 'Student home'],
  ['/student/lessons/:lessonId', 'Lesson'],
  ['/student/roles/:roleId/rules', 'Test rules'],
  ['/student/attempts/:attemptId', 'Test'],
  ['/student/attempts/:attemptId/viva', 'Viva'],
  ['/student/attempts/:attemptId/result', 'Test result'],
  ['/student/jobs', 'Jobs'],
  ['/employer', 'Employer jobs'],
  ['/employer/jobs/:jobId', 'Candidates'],
  ['/employer/jobs/:jobId/candidates/:candidateCode', 'Blind candidate report'],
  ['/employer/jobs/:jobId/invites', 'Employer invites'],
  ['/employer/jobs/:jobId/comparison', 'Candidate comparison'],
  ['/reviewer', 'Reviewer queue'],
  ['/reviewer/reviews/:reviewId', 'Review'],
];

export const appRoutes = [
  { path: '/', element: <Navigate to="/student" replace /> },
  { path: '/student/invites', element: <Navigate to="/student/applications" replace /> },
  { path: '/student/peer', element: <Navigate to="/student/tests" replace /> }, // group sessions became Teach the AI
  // One app with the menu beside each page (see PAGES in App.jsx). It stays mounted between them.
  ...['/student', '/student/tests', '/student/jobs', '/student/applications', '/student/learn', '/student/profile'].map((path) => ({ path, element: pageElement('Student home', ExistingStudentApp, {}, RouteErrorBoundary) })),
  { path: '/employer', element: pageElement('Employer jobs', EmployerPage) },
  { path: '/reviewer', element: pageElement('Reviewer queue', ReviewerPage) },
  { path: '/login', element: pageElement('Login', LoginPage) },
  { path: '/student/live-test', element: pageElement('Live code test', LiveTestPage) },
  { path: '/student/teach', element: pageElement('Teach the AI', TeachPage) },
  // Development only: one person plays both students.
  ...(import.meta.env.DEV ? [{ path: '/student/peer/try', element: pageElement('Try peer teaching alone', QuickTry) }] : []),
  { path: '/student/peer/:sessionId', element: pageElement('Peer teaching room', PeerRoom) },
  // Kept mounted between the list and a student, so the search and the demo account stay.
  ...['/admin', '/admin/students/:candidateCode'].map((path) => ({ path, element: pageElement('Students', AdminPage, {}, RouteErrorBoundary) })),
  { path: '/reviewer/peer', element: pageElement('Peer teaching sessions', ReviewerPeer) },
  ...pathTitles
    .filter(([path]) => !['/student', '/login', '/student/jobs', '/employer', '/reviewer'].includes(path))
    .map(([path, title]) => ({ path, element: pageElement(title) })),
  { path: '*', element: pageElement('Page not found', RoutePlaceholder, { notFound: true }) },
];

export const registeredRoutePaths = appRoutes
  .map(({ path }) => path)
  .filter((path) => path !== '/' && path !== '*');

export default function AppRoutes() {
  const location = useLocation();
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const updateWorker = useRef(null);

  useEffect(() => {
    if (!import.meta.env.PROD) return undefined;
    let active = true;
    import('./registerPwa')
      .then(({ registerPwa }) => {
        if (active) {
          updateWorker.current = registerPwa(() => setUpdateAvailable(true));
        }
      })
      .catch((error) => {
        console.error('Unable to register the app service worker:', error);
      });
    return () => {
      active = false;
    };
  }, []);

  const onTestOrVivaPage = /^\/student\/(?:live-test|teach|peer\/[^/]+|attempts\/[^/]+(?:\/viva)?)$/.test(
    location.pathname
  );

  return (
    <>
      {updateAvailable && !onTestOrVivaPage && (
        <div className="border-b border-[#D8E1F8] bg-white px-4 py-3 text-center" role="status">
          <span className="mr-3 text-sm font-bold">Update available</span>
          <button
            type="button"
            className="min-h-11 rounded-lg bg-[#2554E8] px-4 text-sm font-bold text-white"
            onClick={() => updateWorker.current?.(true)}
          >
            Update app
          </button>
        </div>
      )}
      <Gate>
      <Routes>
        {appRoutes.map(({ path, element }) => (
          <Route key={path} path={path} element={element} />
        ))}
      </Routes>
      </Gate>
    </>
  );
}
