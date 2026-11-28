import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AuthUser, Role } from '../api/types';
import { api, setClientAuthSession, setOnUnauthorizedHandler } from '../api/client';
import { getSubdomainRole } from '../utils/portalUrls';

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  isSuperAdmin: boolean;
  isDoctor: boolean;
  isAdmin: boolean;
  isStaff: boolean;
  hasRole: (role: Role) => boolean;
  canAccessClinical: boolean;
  canControlQueue: boolean;
  canManageSettings: boolean;
  canManageDisplay: boolean;
  loginWithPin: (userId: string, pin: string) => Promise<void>;
  loginWithPassword: (email: string, pass: string) => Promise<void>;
  claimAdminPassword: (password: string, email?: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const subdomainRole = getSubdomainRole();
  const isDedicatedPublicSubdomain =
    subdomainRole === 'daftar' || subdomainRole === 'cek' || subdomainRole === 'tv';

  // Auth token stays in React/JS memory; browser refresh restores session via HttpOnly cookie (/api/auth/me)
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [cookieSessionActive, setCookieSessionActive] = useState<boolean>(false);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(!isDedicatedPublicSubdomain);

  // Clean up any legacy browser-stored tokens & restore HttpOnly cookie session on mount
  useEffect(() => {
    try {
      localStorage.removeItem('mydsc_auth_user_v1');
      localStorage.removeItem('mydsc_auth_token_v1');
    } catch {
      // ignore
    }

    if (isDedicatedPublicSubdomain) {
      setIsAuthLoading(false);
      return;
    }

    let cancelled = false;
    api
      .getCurrentUser()
      .then((res) => {
        if (cancelled) return;
        if (res?.user) {
          setClientAuthSession(null, res.user);
          setUser(res.user);
          setCookieSessionActive(true);
        }
      })
      .catch(() => {
        // ignore unauthenticated state
      })
      .finally(() => {
        if (!cancelled) setIsAuthLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isDedicatedPublicSubdomain]);

  // Keep API client's in-memory session synced
  useEffect(() => {
    setClientAuthSession(token, user);
  }, [token, user]);

  const logout = useCallback(() => {
    api.logout().catch(() => {});
    setClientAuthSession(null, null);
    setUser(null);
    setToken(null);
    setCookieSessionActive(false);
    try {
      localStorage.removeItem('mydsc_auth_user_v1');
      localStorage.removeItem('mydsc_auth_token_v1');
    } catch {
      // ignore
    }
    if (!isDedicatedPublicSubdomain) {
      window.history.replaceState({}, '', '/login');
    }
  }, [isDedicatedPublicSubdomain]);

  useEffect(() => {
    setOnUnauthorizedHandler(() => {
      setUser(null);
      setToken(null);
      setCookieSessionActive(false);
    });
    return () => setOnUnauthorizedHandler(null);
  }, []);

  const loginWithPin = useCallback(async (userId: string, pin: string) => {
    const res = await api.login({ userId, pin });
    setClientAuthSession(res.token, res.user);
    setUser(res.user);
    setToken(res.token);
    setCookieSessionActive(true);
  }, []);

  const loginWithPassword = useCallback(async (identifier: string, password: string) => {
    const clean = identifier.trim();
    const res = await api.login(
      clean.includes('@') ? { email: clean, password } : { username: clean, password }
    );
    setClientAuthSession(res.token, res.user);
    setUser(res.user);
    setToken(res.token);
    setCookieSessionActive(true);
  }, []);

  const claimAdminPassword = useCallback(async (password: string, identifier?: string) => {
    const res = await api.claimAdminPassword(password, identifier);
    setClientAuthSession(res.token, res.user);
    setUser(res.user);
    setToken(res.token);
    setCookieSessionActive(true);
  }, []);

  const roles = user?.roles || [];
  const isSuperAdmin = roles.includes('super_admin');
  const isDoctor = roles.includes('doctor');
  const isAdmin = roles.includes('admin') || isSuperAdmin;
  const isStaff = roles.includes('staff');
  const hasRole = useCallback((role: Role) => roles.includes(role), [roles]);

  // Clinical records & charting (FDI, catatan tindakan, alergi) exclusively for doctors
  const canAccessClinical = isDoctor;
  // Queue chair actions (panggil, mulai, selesai, lewati) exclusively for doctors at dental units
  const canControlQueue = isDoctor;
  // Clinic settings for admin or super_admin
  const canManageSettings = isAdmin || isSuperAdmin;
  // TV display configuration accessible by doctors as well as admins/super_admin
  const canManageDisplay = isDoctor || isAdmin || isSuperAdmin;

  const isAuthValid = Boolean(
    user && user.id && (Boolean(token && token.trim().length > 0) || cookieSessionActive)
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: isAuthValid,
        isAuthLoading,
        isSuperAdmin,
        isDoctor,
        isAdmin,
        isStaff,
        hasRole,
        canAccessClinical,
        canControlQueue,
        canManageSettings,
        canManageDisplay,
        loginWithPin,
        loginWithPassword,
        claimAdminPassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
