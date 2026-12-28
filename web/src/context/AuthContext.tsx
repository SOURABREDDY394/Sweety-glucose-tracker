import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, clearStoredTokens, getStoredToken, setStoredTokens } from '../lib/api';
import type { DoctorSummary, User } from '../lib/types';

interface AuthContextValue {
  user: User | null;
  doctors: DoctorSummary[];
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    role: 'patient' | 'doctor';
    specialty?: string;
  }) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [doctors, setDoctors] = useState<DoctorSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiRequest<{ user: User; doctors: DoctorSummary[] }>('/auth/me');
      setUser(data.user);
      setDoctors(data.doctors ?? []);
    } catch {
      clearStoredTokens();
      setUser(null);
      setDoctors([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (getStoredToken()) {
      void refreshUser();
    } else {
      setLoading(false);
    }
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<{ user: User; accessToken: string; refreshToken: string }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) },
      false,
    );
    setStoredTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    void apiRequest<{ user: User; doctors: DoctorSummary[] }>('/auth/me')
      .then((m) => setDoctors(m.doctors ?? []))
      .catch(() => undefined);
    return data.user;
  }, []);

  const register = useCallback(
    async (payload: {
      email: string;
      password: string;
      fullName: string;
      role: 'patient' | 'doctor';
      specialty?: string;
    }) => {
      const data = await apiRequest<{ user: User; accessToken: string; refreshToken: string }>(
        '/auth/register',
        { method: 'POST', body: JSON.stringify(payload) },
        false,
      );
      setStoredTokens(data.accessToken, data.refreshToken);
      setUser(data.user);
      setDoctors([]);
      return data.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    await apiRequest('/auth/logout', { method: 'POST' }, false).catch(() => undefined);
    clearStoredTokens();
    setUser(null);
    setDoctors([]);
  }, []);

  return (
    <AuthContext.Provider value={{ user, doctors, loading, login, register, logout, refreshUser, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
