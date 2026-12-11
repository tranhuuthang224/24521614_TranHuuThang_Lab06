import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  type Auth,
  type Unsubscribe,
} from 'firebase/auth';
import type { AuthCredentials, AuthSessionUser, RegistrationPayload } from '../types/auth';

/**
 * Exercise 0.1: Firebase v10+ Modular SDK with strict VITE_* client env isolation.
 * Zero hardcoded API keys, zero legacy v8 namespaced `firebase.initializeApp()` calls.
 */
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
);

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;

if (isFirebaseConfigured) {
  firebaseApp = getApps()[0] ?? initializeApp(firebaseConfig);
  firebaseAuth = getAuth(firebaseApp);
}

type SessionListener = (user: AuthSessionUser | null) => void;

const demoListeners = new Set<SessionListener>();
let activeDemoUser: AuthSessionUser | null = null;

function notifyDemoListeners(user: AuthSessionUser | null): void {
  activeDemoUser = user;
  for (const listener of demoListeners) {
    listener(user);
  }
}

export const auth = {
  get currentUser(): AuthSessionUser | null {
    if (firebaseAuth?.currentUser) {
      const fbUser = firebaseAuth.currentUser;
      return {
        uid: fbUser.uid,
        email: fbUser.email ?? 'verified@uit.edu.vn',
        displayName: fbUser.displayName ?? fbUser.email?.split('@')[0] ?? 'Analyst',
        isDemoSession: false,
        getIdToken: () => fbUser.getIdToken(),
      };
    }
    return activeDemoUser;
  },
};

export function subscribeToAuthState(listener: SessionListener): Unsubscribe {
  if (firebaseAuth) {
    return onAuthStateChanged(firebaseAuth, (fbUser) => {
      if (!fbUser) {
        listener(null);
        return;
      }
      listener({
        uid: fbUser.uid,
        email: fbUser.email ?? 'verified@uit.edu.vn',
        displayName: fbUser.displayName ?? fbUser.email?.split('@')[0] ?? 'Analyst',
        isDemoSession: false,
        getIdToken: () => fbUser.getIdToken(),
      });
    });
  }

  demoListeners.add(listener);
  listener(activeDemoUser);
  return () => {
    demoListeners.delete(listener);
  };
}

export async function signInUser(credentials: AuthCredentials): Promise<AuthSessionUser> {
  if (firebaseAuth) {
    const result = await signInWithEmailAndPassword(
      firebaseAuth,
      credentials.email,
      credentials.password,
    );
    const fbUser = result.user;
    return {
      uid: fbUser.uid,
      email: fbUser.email ?? credentials.email,
      displayName: fbUser.displayName ?? credentials.email.split('@')[0] ?? 'Analyst',
      isDemoSession: false,
      getIdToken: () => fbUser.getIdToken(),
    };
  }

  const handle = credentials.email.split('@')[0] ?? 'analyst';
  const uid = `demo-${handle.toLowerCase().replace(/[^a-z0-9]/g, '') || 'user'}`;
  const demoUser: AuthSessionUser = {
    uid,
    email: credentials.email,
    displayName: handle,
    isDemoSession: true,
    getIdToken: async () => `dev-token:${uid}:${handle}`,
  };
  notifyDemoListeners(demoUser);
  return demoUser;
}

export async function registerUser(payload: RegistrationPayload): Promise<AuthSessionUser> {
  if (firebaseAuth) {
    const result = await createUserWithEmailAndPassword(
      firebaseAuth,
      payload.email,
      payload.password,
    );
    await updateProfile(result.user, { displayName: payload.username });
    const fbUser = result.user;
    return {
      uid: fbUser.uid,
      email: fbUser.email ?? payload.email,
      displayName: payload.username,
      isDemoSession: false,
      getIdToken: () => fbUser.getIdToken(),
    };
  }

  const uid = `demo-${payload.username.toLowerCase().replace(/[^a-z0-9]/g, '') || 'user'}`;
  const demoUser: AuthSessionUser = {
    uid,
    email: payload.email,
    displayName: payload.username,
    isDemoSession: true,
    getIdToken: async () => `dev-token:${uid}:${payload.username}`,
  };
  notifyDemoListeners(demoUser);
  return demoUser;
}

export async function signOutUser(): Promise<void> {
  if (firebaseAuth) {
    await signOut(firebaseAuth);
    return;
  }
  notifyDemoListeners(null);
}

export function resetDemoSessionForTests(): void {
  activeDemoUser = null;
  demoListeners.clear();
}
