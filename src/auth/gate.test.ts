import { describe, expect, it } from 'vitest';
import { afterLogin, detour } from './gate';
import type { Session } from './session';

const as = (type: Session['user']['type']): Session => ({ token: 't', user: { id: 'u', type, candidateCode: null } });

describe('login before the portal', () => {
  it('sends a visitor to the login page and remembers the address', () => {
    expect(detour('/student', '', null)).toBe('/login');
    expect(detour('/student/peer', '?code=AB12', null)).toBe('/login?next=%2Fstudent%2Fpeer%3Fcode%3DAB12');
    expect(detour('/employer', '', null)).toBe('/login?next=%2Femployer');
  });
  it('lets the right account in and sends the others to their own page', () => {
    expect(detour('/student/tests', '', as('student'))).toBeNull();
    expect(detour('/student/tests', '', as('employer'))).toBe('/employer');
  });
  it('leaves the login and the admin page open', () => {
    for (const path of ['/login', '/admin', '/reviewer']) expect(detour(path, '', null)).toBeNull();
  });
  it('only goes on to a page of this account', () => {
    expect(afterLogin('student', '/student/peer?code=AB12')).toBe('/student/peer?code=AB12');
    for (const next of ['/employer', '//evil.example', 'https://evil.example/student', null]) expect(afterLogin('student', next)).toBe('/student');
  });
});
