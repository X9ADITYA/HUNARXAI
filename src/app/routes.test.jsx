import { describe, expect, it } from 'vitest';
import { matchRoutes } from 'react-router-dom';
import { appRoutes } from './AppRoutes';

describe('registered app routes', () => {
  it.each([
    '/login',
    '/student',
    '/student/tests',
    '/student/live-test',
    '/student/peer',
    '/student/peer/session-1',
    '/reviewer/peer',
    '/admin',
    '/admin/students/C-7K2M',
    '/student/lessons/lesson-1',
    '/student/roles/data-analyst/rules',
    '/student/attempts/attempt-1',
    '/student/attempts/attempt-1/viva',
    '/student/attempts/attempt-1/result',
    '/student/jobs',
    '/student/invites',
    '/employer',
    '/employer/jobs/job-1',
    '/employer/jobs/job-1/candidates/C-104',
    '/employer/jobs/job-1/invites',
    '/employer/jobs/job-1/comparison',
    '/reviewer',
    '/reviewer/reviews/review-1',
  ])('matches %s', (pathname) => {
    expect(matchRoutes(appRoutes, pathname)).not.toBeNull();
  });

  it('gives the peer teaching pages their own routes', () => {
    expect(matchRoutes(appRoutes, '/student/peer/session-1')?.at(-1)?.route.path).toBe('/student/peer/:sessionId');
  });

  it('shows tests, jobs and the discussion start inside the app, and a running test on its own', () => {
    const page = (path) => matchRoutes(appRoutes, path).at(-1).route.element.props.children.props.children.type;
    const app = page('/student');
    for (const path of ['/student/tests', '/student/jobs', '/student/applications', '/student/learn', '/student/profile', '/student/peer']) expect(page(path)).toBe(app);
    for (const path of ['/student/live-test', '/student/peer/session-1']) expect(page(path)).not.toBe(app);
  });

  it('matches unknown paths with the fallback route', () => {
    expect(matchRoutes(appRoutes, '/not-a-page')?.at(-1)?.route.path).toBe('*');
  });
});
