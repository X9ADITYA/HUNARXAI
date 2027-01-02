// Who is signed in. The token is our backend's, not Firebase's.

export type Session = { token: string; user: { id: string; type: 'student' | 'employer' | 'reviewer'; candidateCode: string | null; name?: string } };

const TOKEN = 'benchwork_token'; // the name the API client already reads
const USER = 'hunarx_user';

export function saveSession(session: Session) {
  localStorage.setItem(TOKEN, session.token);
  localStorage.setItem(USER, JSON.stringify(session.user));
}

const ADMIN = 'hunarx_admin'; // only for this tab, and beside a student who is signed in

export const saveAdmin = (token: string) => sessionStorage.setItem(ADMIN, token);
export const clearAdmin = () => sessionStorage.removeItem(ADMIN);

/** The token the admin code gave, or null. */
export function loadAdmin(now = Date.now()): string | null {
  const token = sessionStorage.getItem(ADMIN);
  return token && alive(token, now) ? token : null;
}

function alive(token: string, now: number): boolean {
  try {
    return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000 > now;
  } catch {
    return false;
  }
}

export function clearSession() {
  localStorage.removeItem(TOKEN);
  localStorage.removeItem(USER);
}

/** The saved session, or null when there is none or its token has expired. */
export function loadSession(now = Date.now()): Session | null {
  try {
    const token = localStorage.getItem(TOKEN);
    const user = JSON.parse(localStorage.getItem(USER) ?? 'null');
    if (!token || !user) return null;
    return alive(token, now) ? { token, user } : null;
  } catch {
    return null;
  }
}
