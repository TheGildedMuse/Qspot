import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {doc, getDoc, serverTimestamp, setDoc} from 'firebase/firestore';
import {auth, db, handleFirestoreError, OperationType} from '../lib/firebase';
import {LIMITS, type UserProfile} from '../types/qspot';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  userProfile: UserProfile | null;
  profileLoading: boolean;
  refreshProfile: () => Promise<UserProfile | null>;
  signInWithGoogle: () => Promise<User>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<User>;
  signInWithEmail: (email: string, password: string) => Promise<User>;
  resendVerificationEmail: () => Promise<void>;
  refreshEmailVerification: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function ensureUserProfileDoc(firebaseUser: User): Promise<UserProfile | null> {
  if (!firebaseUser.emailVerified) {
    return null;
  }

  const userRef = doc(db, 'users', firebaseUser.uid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const safeName = (
      firebaseUser.displayName ||
      firebaseUser.email?.split('@')[0] ||
      'Business Owner'
    )
      .trim()
      .slice(0, LIMITS.displayNameMax);

    const safeEmail = (firebaseUser.email || 'owner@qspot.local').trim().slice(0, LIMITS.emailMax);

    const newProfile: UserProfile = {
      uid: firebaseUser.uid,
      email: safeEmail,
      displayName: safeName || 'Business Owner',
      subscriptionTier: 'none',
      subscriptionStatus: 'inactive',
    };

    await setDoc(userRef, {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const created = await getDoc(userRef);
    return created.exists() ? (created.data() as UserProfile) : newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
  }
}

export const AuthProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadProfile = useCallback(async (firebaseUser: User | null): Promise<UserProfile | null> => {
    if (!firebaseUser) {
      setUserProfile(null);
      return null;
    }
    setProfileLoading(true);
    try {
      const profile = await ensureUserProfileDoc(firebaseUser);
      setUserProfile(profile);
      return profile;
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        await loadProfile(nextUser);
      } else {
        setUserProfile(null);
      }
    });
    return unsub;
  }, [loadProfile]);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) {
      setUserProfile(null);
      return null;
    }
    return loadProfile(auth.currentUser);
  }, [loadProfile]);

  const signInWithGoogle = useCallback(async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({prompt: 'select_account'});
    const cred = await signInWithPopup(auth, provider);
    await loadProfile(cred.user);
    return cred.user;
  }, [loadProfile]);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const cleanName = displayName.trim().slice(0, LIMITS.displayNameMax);
      if (cleanName) {
        await updateProfile(cred.user, {displayName: cleanName});
      }
      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user);
      }
      setUser({...cred.user});
      await loadProfile(cred.user);
      return cred.user;
    },
    [loadProfile]
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await loadProfile(cred.user);
      return cred.user;
    },
    [loadProfile]
  );

  const resendVerificationEmail = useCallback(async () => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      await sendEmailVerification(auth.currentUser);
    }
  }, []);

  const refreshEmailVerification = useCallback(async () => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    await auth.currentUser.getIdToken(true);
    setUser(auth.currentUser);
    if (auth.currentUser.emailVerified) {
      await loadProfile(auth.currentUser);
      return true;
    }
    return false;
  }, [loadProfile]);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setUser(null);
    setUserProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        userProfile,
        profileLoading,
        refreshProfile,
        signInWithGoogle,
        signUpWithEmail,
        signInWithEmail,
        resendVerificationEmail,
        refreshEmailVerification,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
