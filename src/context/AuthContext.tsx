import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { auth, db } from '../lib/firebase';
import { ADMIN_EMAIL } from '../types/problem';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isFirebaseAdmin: boolean;
  adminToken: string | null;
  adminEmail: string | null;
  setAdminToken: (token: string | null, email?: string | null) => void;
  signInWithGoogle: () => Promise<User | null>;
  logout: () => Promise<void>;
  authError: string | null;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  // Kept strictly in React memory (never localStorage) for security
  const [adminToken, setAdminTokenState] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const setAdminToken = useCallback((token: string | null, email?: string | null) => {
    setAdminTokenState(token);
    if (!token) {
      setAdminEmail(null);
    } else if (email !== undefined) {
      setAdminEmail(email);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser && nextUser.emailVerified) {
        if (nextUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
          setIsFirebaseAdmin(true);
        } else {
          try {
            const snap = await getDoc(doc(db, 'admins', nextUser.uid));
            setIsFirebaseAdmin(snap.exists());
          } catch {
            setIsFirebaseAdmin(false);
          }
        }
      } else {
        setIsFirebaseAdmin(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthError(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      return result.user;
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return null;
      }
      setAuthError('Unable to complete Google sign-in. Please allow popups and try again.');
      return null;
    }
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    setAdminToken(null);
    await signOut(auth);
  }, [setAdminToken]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isFirebaseAdmin,
        adminToken,
        adminEmail,
        setAdminToken,
        signInWithGoogle,
        logout,
        authError,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
