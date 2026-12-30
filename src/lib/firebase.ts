import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

export function formatFirebaseAuthError(error: unknown): string {
  const err = error as { code?: string; message?: string } | null;
  const code = err?.code || '';
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google Sign-In popup. Please allow popups for this site and try again, or sign in with email and password.';
    case 'auth/popup-closed-by-user':
      return 'The Google Sign-In window was closed before completing sign-in. Please try again.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in window was opened. Please close extra popups and try again.';
    case 'auth/unauthorized-domain':
      return `Google Sign-In is not authorized for "${hostname}". Add this domain in Firebase Console → Authentication → Settings → Authorized domains, or sign in with email and password.`;
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is currently disabled in Firebase Console. Enable it under Authentication → Sign-in method, or sign in with email and password.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Google Sign-In. Please check your connection and try again.';
    case 'auth/web-storage-unsupported':
      return 'Third-party cookies or storage are blocked in this browser. Open the app in a regular tab or sign in with email and password.';
    case 'auth/internal-error':
      return 'Google Sign-In hit an internal browser or domain error. Open the app in a new tab (outside the embedded preview) or sign in with email and password.';
    default:
      if (code) {
        return `Google Sign-In failed (${code}). You can also sign in with email and password.`;
      }
      if (err?.message) {
        return err.message;
      }
      return 'Google sign-in could not be completed. Please try again or sign in with email and password.';
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
