import { useEffect, useState } from 'react';
import {
  registerUser,
  signInUser,
  signOutUser,
  subscribeToAuthState,
} from '../lib/firebase';
import type { AuthCredentials, AuthSessionUser, RegistrationPayload } from '../types/auth';

export interface UseAuthResult {
  user: AuthSessionUser | null;
  loading: boolean;
  signIn: (credentials: AuthCredentials) => Promise<AuthSessionUser>;
  register: (payload: RegistrationPayload) => Promise<AuthSessionUser>;
  signOut: () => Promise<void>;
}

/**
 * Exercise 0.1: Kill Keystroke Auth Storms.
 * Subscribes to Firebase `onAuthStateChanged` strictly ONCE on mount (`[]`),
 * completely eliminating the legacy `useEffect([user, username])` re-subscription storm.
 */
export function useAuth(
  subscribeFn: typeof subscribeToAuthState = subscribeToAuthState,
): UseAuthResult {
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const unsubscribe = subscribeFn((nextUser) => {
      setUser(nextUser);
      setLoading(false);
    });

    return () => {
      unsubscribe();
    };
  }, [subscribeFn]);

  return {
    user,
    loading,
    signIn: signInUser,
    register: registerUser,
    signOut: signOutUser,
  };
}
