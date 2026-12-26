// Firebase proves who the person is; our backend then issues its own token.
import { saveSession, type Session } from './session';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseReady = Object.values(config).every(Boolean);

export type Method =
  | { kind: 'google' }
  | { kind: 'email'; email: string; password: string; create: boolean; name?: string };

async function auth() {
  const [{ initializeApp, getApps }, sdk] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
  return { sdk, instance: sdk.getAuth(getApps()[0] ?? initializeApp(config)) };
}

export async function signIn(method: Method, accountType: 'student' | 'employer'): Promise<Session> {
  const { sdk, instance } = await auth();
  let credential;
  if (method.kind === 'google') {
    credential = await sdk.signInWithPopup(instance, new sdk.GoogleAuthProvider());
  } else if (method.create) {
    credential = await sdk.createUserWithEmailAndPassword(instance, method.email, method.password);
    if (method.name) await sdk.updateProfile(credential.user, { displayName: method.name });
  } else {
    credential = await sdk.signInWithEmailAndPassword(instance, method.email, method.password);
  }
  // Forced refresh, so a name just set is inside the token.
  const idToken = await credential.user.getIdToken(true);
  const base = import.meta.env.VITE_API_URL || 'http://localhost:8000';
  const reply = await fetch(`${base}/api/auth/firebase`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken, accountType }),
    signal: AbortSignal.timeout(20_000),
  });
  const body = await reply.json().catch(() => null);
  if (!reply.ok) throw new Error(body?.error?.message ?? `Sign-in failed (${reply.status})`);
  // Their own name, kept only on their own device, to show who is signed in.
  body.user.name = credential.user.displayName ?? '';
  saveSession(body);
  return body;
}

export async function signOutFirebase() {
  if (!firebaseReady) return;
  const { sdk, instance } = await auth();
  await sdk.signOut(instance);
}

const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'The email or password is not right.',
  'auth/email-already-in-use': 'This email already has an account. Sign in instead.',
  'auth/weak-password': 'Use a password of at least 6 characters.',
  'auth/popup-closed-by-user': 'The Google window was closed before signing in.',
  'auth/operation-not-allowed': 'This sign-in method is not turned on in Firebase.',
  'auth/unauthorized-domain': 'Add this website to the authorised domains in Firebase.',
  'auth/network-request-failed': 'No connection to Google. Check the internet and try again.',
};

export const explain = (error: any): string => MESSAGES[error?.code] ?? error?.message ?? 'Sign-in failed.';
