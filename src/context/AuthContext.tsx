import React, { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react';
import { UserProfile } from '../types/lms';
import { apiRequest, notifyContentUpdated, setAuthToken, setCsrfToken } from '../services/lmsService';

export interface AuthSessionUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: string;
  isAdmin: boolean;
}

interface AuthResponsePayload {
  token?: string;
  csrfToken?: string;
  uid: string;
  email: string;
  name?: string;
  role: string;
  isAdmin: boolean;
  profile: UserProfile | null;
}

interface AuthContextValue {
  user: AuthSessionUser | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  loading: boolean;
  authError: string | null;
  clearError: () => void;
  loginWithEmail: (email: string, password: string) => Promise<{ isAdmin: boolean }>;
  completeAdminBootstrap: (
    fullName: string,
    email: string,
    password: string,
    bootstrapSecret: string
  ) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapPayloadToSessionUser(data: AuthResponsePayload): AuthSessionUser {
  return {
    uid: data.uid,
    email: data.email,
    displayName: data.profile?.fullName || data.name || data.email.split('@')[0],
    photoURL: data.profile?.photoURL || '',
    role: data.role || 'admin',
    isAdmin: Boolean(data.isAdmin),
  };
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const applySession = useCallback((data: AuthResponsePayload | null) => {
    if (!data || !data.isAdmin) {
      setAuthToken(null);
      setCsrfToken(null);
      setUser(null);
      setProfile(null);
      setIsAdmin(false);
      return;
    }
    setAuthToken(data.token || null);
    if (data.csrfToken) {
      setCsrfToken(data.csrfToken);
    }
    setUser(mapPayloadToSessionUser(data));
    setProfile(data.profile || null);
    setIsAdmin(true);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const data = await apiRequest<AuthResponsePayload>('/api/auth/session');
      applySession(data);
    } catch {
      applySession(null);
    }
  }, [applySession]);

  useEffect(() => {
    void refreshSession().finally(() => setLoading(false));
  }, [refreshSession]);

  const loginWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    try {
      const data = await apiRequest<AuthResponsePayload>('/api/admin/login', {
        method: 'POST',
        requireAuthToken: false,
        body: JSON.stringify({ email: email.trim(), password }),
      });
      applySession(data);
      notifyContentUpdated();
      return { isAdmin: Boolean(data.isAdmin) };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Administrator sign-in failed.';
      setAuthError(message);
      throw new Error(message);
    }
  };

  const completeAdminBootstrap = async (
    fullName: string,
    email: string,
    password: string,
    bootstrapSecret: string
  ) => {
    setAuthError(null);
    try {
      const data = await apiRequest<AuthResponsePayload>('/api/admin/bootstrap', {
        method: 'POST',
        requireAuthToken: false,
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          bootstrapSecret: bootstrapSecret.trim(),
        }),
      });
      applySession(data);
      notifyContentUpdated();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Administrator setup failed.';
      setAuthError(message);
      throw new Error(message);
    }
  };

  const logout = async () => {
    setAuthError(null);
    await apiRequest('/api/auth/logout', { method: 'POST', requireAuthToken: false }).catch(() => {});
    applySession(null);
    notifyContentUpdated();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        loading,
        authError,
        clearError: () => setAuthError(null),
        loginWithEmail,
        completeAdminBootstrap,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
