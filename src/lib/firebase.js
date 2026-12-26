import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

export function handleFirestoreError(error, operationType, path) {
  const u = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid ?? null,
      email: u?.email ?? null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId ?? null,
      providerInfo: u?.providerData?.map((p) => ({
        providerId: p.providerId,
        email: p.email,
      })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getStandaloneUrl() {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
  }
  return url.toString();
}

export function isEmbeddedPreview() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function signInWithGoogle() {
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    return { redirectedToLocalhost: true };
  }
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return { user: result.user };
  } catch (err) {
    const code = err?.code || '';
    const needsStandalone = [
      'auth/popup-blocked',
      'auth/popup-closed-by-user',
      'auth/cancelled-popup-request',
      'auth/unauthorized-domain',
    ].includes(code);
    return { error: err, code, needsStandalone, standaloneUrl: standaloneUrl.toString() };
  }
}

export async function logoutUser() {
  await signOut(auth);
}
