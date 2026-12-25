// Which address needs which account. The server checks every request itself; this only decides what is shown.
import type { Session } from './session';

export const HOME = { student: '/student', employer: '/employer', reviewer: '/reviewer' } as const;

/** The admin and reviewer pages ask for their own code, so they are not listed here. */
const roleFor = (path: string): 'student' | 'employer' | null =>
  /^\/student(\/|$)/.test(path) ? 'student' : /^\/employer(\/|$)/.test(path) ? 'employer' : null;

/** Where to go instead, or null when the page may be shown. */
export function detour(path: string, search: string, session: Session | null): string | null {
  const role = roleFor(path);
  if (!role || session?.user.type === role) return null;
  if (session) return HOME[session.user.type];
  return path === HOME.student ? '/login' : `/login?next=${encodeURIComponent(path + search)}`;
}

/** The page after signing in: the one that was asked for, if this account may open it. */
export function afterLogin(type: Session['user']['type'], next: string | null): string {
  return next && roleFor(next.split('?')[0]) === type ? next : HOME[type];
}
