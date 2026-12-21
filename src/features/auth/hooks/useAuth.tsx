import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import {
  api,
  getSessions,
  addSession,
  removeSession,
  switchSession,
  clearAllSessions,
  getCurrentAccessToken,
  getCurrentRefreshToken,
  ensureValidToken,
  isTokenExpiringSoon,
} from '@shared/api/client';
import type { User, LoginResponse, CallbackResponse } from '@shared/types';
import { updateNotifyOnEventDay } from '@features/settings/lib/settingsApi';

import { STORAGE_KEYS } from '@shared/storage';

interface SessionInfo {
  userId: string;
  name: string;
  username: string;
  host: string;
  isAdmin: boolean;
  avatarUrl: string | null;
}

interface AuthContextType {
  sessions: SessionInfo[];
  activeIndex: number;
  user: User | null;
  loading: boolean;
  login: (host: string) => Promise<LoginResponse>;
  handleCallback: (session: string, csrfToken: string) => Promise<User>;
  handleAddAccountCallback: (session: string, csrfToken: string) => Promise<User>;
  switchAccount: (index: number) => Promise<void>;
  removeAccount: (index: number) => void;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  updateNotificationSettings: (enabled: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [activeIndex, setActiveIndex] = useState(() => {
    const idx = localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION);
    return idx ? parseInt(idx, 10) : 0;
  });
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const sessions = getSessions().map((s) => ({
    userId: s.userId,
    name: s.name,
    username: s.username,
    host: s.host,
    isAdmin: s.isAdmin,
    avatarUrl: s.avatarUrl,
  }));

  const fetchUser = useCallback(async () => {
    const token = getCurrentAccessToken();
    const refreshToken = getCurrentRefreshToken();

    if (!token && !refreshToken) {
      setLoading(false);
      return;
    }

    try {
      if (!token || isTokenExpiringSoon(token)) {
        if (refreshToken) {
          await ensureValidToken();
        }
      }
      const u = await api<User>('/auth/me');
      setUser(u);
    } catch {
      if (!getCurrentRefreshToken()) {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, [activeIndex]);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  const login = async (host: string): Promise<LoginResponse> => {
    const res = await api<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ host }),
    });
    return res;
  };

  const handleCallback = useCallback(async (session: string, csrfToken: string) => {
    const res = await api<CallbackResponse>('/auth/callback', {
      method: 'POST',
      body: JSON.stringify({ session, csrf_token: csrfToken }),
    });
    clearAllSessions();
    addSession({
      userId: res.user.id,
      jwt: res.jwt,
      refreshToken: res.refresh_token,
      name: res.user.name,
      username: res.user.misskey_username,
      host: res.user.misskey_host,
      isAdmin: res.user.is_admin,
      avatarUrl: res.user.avatar_url,
    });
    setActiveIndex(0);
    setUser(res.user);
    return res.user;
  }, []);

  const handleAddAccountCallback = useCallback(async (session: string, csrfToken: string) => {
    const res = await api<CallbackResponse>('/auth/callback', {
      method: 'POST',
      body: JSON.stringify({ session, csrf_token: csrfToken }),
    });
    addSession({
      userId: res.user.id,
      jwt: res.jwt,
      refreshToken: res.refresh_token,
      name: res.user.name,
      username: res.user.misskey_username,
      host: res.user.misskey_host,
      isAdmin: res.user.is_admin,
      avatarUrl: res.user.avatar_url,
    });
    const newIndex = getSessions().findIndex((s) => s.userId === res.user.id);
    if (newIndex >= 0) {
      switchSession(newIndex);
      setActiveIndex(newIndex);
    }
    setUser(res.user);
    return res.user;
  }, []);

  const switchAccount = async (index: number) => {
    const targetUserId = getSessions()[index]?.userId;
    switchSession(index);
    setActiveIndex(index);
    try {
      const u = await api<User>('/auth/me');
      setUser(u);
    } catch {
      const currentIndex =
        targetUserId !== undefined ? getSessions().findIndex((s) => s.userId === targetUserId) : -1;
      if (currentIndex >= 0) {
        removeSession(currentIndex);
      }

      const remaining = getSessions();
      if (remaining.length === 0) {
        setUser(null);
        setActiveIndex(0);
        return;
      }

      const stored = parseInt(localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION) || '0', 10);
      const next = Number.isNaN(stored) ? 0 : Math.min(Math.max(stored, 0), remaining.length - 1);
      switchSession(next);
      setActiveIndex(next);
      await fetchUser();
    }
  };

  const removeAccountHandler = (index: number) => {
    removeSession(index);
    const remaining = getSessions();
    if (remaining.length === 0) {
      setUser(null);
      setActiveIndex(0);
      return;
    }

    let next = activeIndex;
    if (next < 0 || next >= remaining.length) {
      const stored = parseInt(localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION) || '0', 10);
      next = Number.isNaN(stored) ? 0 : Math.min(Math.max(stored, 0), remaining.length - 1);
    }
    switchSession(next);
    setActiveIndex(next);
    fetchUser();
  };

  const logout = async () => {
    try {
      await api('/auth/revoke', { method: 'POST' });
    } catch {}
    removeSession(activeIndex);
    if (getSessions().length > 0) {
      const newIdx = Math.max(0, activeIndex - 1);
      switchSession(newIdx);
      setActiveIndex(newIdx);
      fetchUser();
    } else {
      setUser(null);
    }
  };

  const deleteAccount = async () => {
    await api('/auth/account', { method: 'DELETE' });
    removeSession(activeIndex);
    if (getSessions().length > 0) {
      const newIdx = Math.max(0, activeIndex - 1);
      switchSession(newIdx);
      setActiveIndex(newIdx);
      fetchUser();
    } else {
      setUser(null);
    }
  };

  const updateNotificationSettings = useCallback(async (enabled: boolean) => {
    const updated = await updateNotifyOnEventDay(enabled);
    setUser(updated);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        sessions,
        activeIndex,
        user,
        loading,
        login,
        handleCallback,
        handleAddAccountCallback,
        switchAccount,
        removeAccount: removeAccountHandler,
        logout,
        deleteAccount,
        updateNotificationSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
