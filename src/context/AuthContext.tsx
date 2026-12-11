import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, logOut, signInWithGoogle } from '../lib/firebase';
import { fetchCurrentUser } from '../services/apiClient';
import type { AuthenticatedUserProfile } from '../types/api';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: AuthenticatedUserProfile | null;
  loading: boolean;
  error: string | null;
  isAdmin: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AuthenticatedUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setError(null);
      if (!user) {
        setProfile(null);
        setLoading(false);
        return;
      }
      try {
        const synced = await fetchCurrentUser();
        setProfile(synced);
      } catch (err) {
        setProfile(null);
        setError(
          err instanceof Error ? err.message : 'Unable to load account profile from server.',
        );
      } finally {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const signIn = useCallback(async () => {
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in was cancelled or failed.');
    }
  }, []);

  const signOut = useCallback(async () => {
    setError(null);
    try {
      await logOut();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign out right now.');
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        error,
        isAdmin: profile?.role === 'admin',
        signIn,
        signOut,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
}
