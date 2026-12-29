import { STORAGE_KEYS } from '@shared/storage';
import type { User } from '@shared/types';

const API_BASE = (
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8080' : '')
).replace(/\/+$/, '');

const HTTP_STATUS = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NO_CONTENT: 204,
} as const;

export const TOKEN_REFRESH_SKEW_SECONDS = 60;
const TOKEN_PROACTIVE_REFRESH_SECONDS = 120;
const TOKEN_CHECK_INTERVAL_MS = 60000;
const REFRESH_RETRY_DELAY_MS = 200;

export function eventOGPImageUrl(id: string, version?: string | number): string {
  const suffix = version !== undefined ? `?v=${version}` : '';
  return `${API_BASE}/api/ogp/events/${id}/image${suffix}`;
}

export function apiAssetUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

export interface StoredSession {
  userId: string;
  jwt: string;
  refreshToken: string;
  name: string;
  username: string;
  host: string;
  isAdmin: boolean;
  avatarUrl: string | null;
}

function loadSessions(): StoredSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SESSIONS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveSessions(newSessions: StoredSession[]) {
  localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(newSessions));
}

let sessions: StoredSession[] = loadSessions();
let activeIndex: number = (() => {
  const idx = localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION);
  return idx ? parseInt(idx, 10) : 0;
})();

function loadActiveIndex(): number {
  const idx = localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION);
  return idx ? parseInt(idx, 10) : 0;
}

window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEYS.SESSIONS) {
    sessions = loadSessions();
  }
  if (e.key === STORAGE_KEYS.ACTIVE_SESSION) {
    activeIndex = loadActiveIndex();
  }
});

const refreshPromises = new Map<string, Promise<boolean>>();

interface RefreshLockManager {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

async function withRefreshLock<T>(callback: () => Promise<T>): Promise<T> {
  if (typeof navigator === 'undefined') return callback();
  const locks = (navigator as unknown as { locks?: RefreshLockManager }).locks;
  if (!locks) return callback();
  return locks.request('miSchedule-token-refresh', callback);
}

export function getSessions(): StoredSession[] {
  return sessions;
}

export function getActiveSession(): StoredSession | null {
  if (sessions.length === 0 || activeIndex >= sessions.length) return null;
  return sessions[activeIndex];
}

export function addSession(session: StoredSession) {
  const existing = sessions.findIndex((s) => s.userId === session.userId);
  if (existing >= 0) {
    sessions[existing] = session;
  } else {
    sessions.push(session);
  }
  activeIndex = sessions.length - 1;
  saveSessions(sessions);
  localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, String(activeIndex));
}

export function removeSession(index: number) {
  sessions.splice(index, 1);
  if (index < activeIndex) {
    activeIndex--;
  } else if (activeIndex >= sessions.length) {
    activeIndex = Math.max(0, sessions.length - 1);
  }
  saveSessions(sessions);
  localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, String(activeIndex));
}

export function switchSession(index: number) {
  if (index >= 0 && index < sessions.length) {
    activeIndex = index;
    localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, String(activeIndex));
  }
}

export function clearAllSessions() {
  sessions = [];
  activeIndex = 0;
  localStorage.removeItem(STORAGE_KEYS.SESSIONS);
  localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
}

export function getCurrentAccessToken(): string | null {
  const s = getActiveSession();
  return s?.jwt ?? null;
}

export function getCurrentRefreshToken(): string | null {
  const s = getActiveSession();
  return s?.refreshToken ?? null;
}

export function updateSessionTokens(userId: string, jwt: string, refreshToken: string) {
  sessions = loadSessions();
  const index = sessions.findIndex((s) => s.userId === userId);
  if (index < 0) return;
  sessions[index] = { ...sessions[index], jwt, refreshToken };
  saveSessions(sessions);
}

export function updateActiveTokens(jwt: string, refreshToken: string) {
  const s = getActiveSession();
  if (s) updateSessionTokens(s.userId, jwt, refreshToken);
}

function removeSessionByUserId(userId: string) {
  sessions = loadSessions();
  const index = sessions.findIndex((s) => s.userId === userId);
  if (index < 0) return;

  sessions.splice(index, 1);
  activeIndex = loadActiveIndex();
  if (index < activeIndex) {
    activeIndex--;
  } else if (activeIndex >= sessions.length) {
    activeIndex = Math.max(0, sessions.length - 1);
  }
  saveSessions(sessions);
  localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, String(activeIndex));
}

export function isTokenExpiringSoon(
  token: string | null,
  skewSeconds = TOKEN_REFRESH_SKEW_SECONDS,
): boolean {
  if (!token) return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const rawPayload = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(rawPayload);
    if (!payload.exp) return false;
    const nowInSeconds = Math.floor(Date.now() / 1000);
    return payload.exp - nowInSeconds <= skewSeconds;
  } catch {
    return false;
  }
}

async function refreshAccessToken(userId: string, expectedRefreshToken: string): Promise<boolean> {
  return withRefreshLock(async () => {
    sessions = loadSessions();
    activeIndex = loadActiveIndex();
    const session = sessions.find((s) => s.userId === userId);
    if (!session?.refreshToken) return false;
    if (session.refreshToken !== expectedRefreshToken) {
      return true;
    }

    try {
      const res = await fetch(`${API_BASE}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: expectedRefreshToken }),
      });

      if (res.status === HTTP_STATUS.UNAUTHORIZED) {
        await new Promise((r) => setTimeout(r, REFRESH_RETRY_DELAY_MS));
        sessions = loadSessions();
        const latest = sessions.find((s) => s.userId === userId);
        if (latest && latest.refreshToken !== expectedRefreshToken && latest.jwt) {
          return true;
        }
        removeSessionByUserId(userId);
        return false;
      }

      if (res.status === HTTP_STATUS.FORBIDDEN) {
        removeSessionByUserId(userId);
        return false;
      }

      if (!res.ok) return false;

      const data = await res.json();
      updateSessionTokens(userId, data.jwt, data.refresh_token);
      return true;
    } catch {
      return false;
    }
  });
}

export async function ensureValidToken(): Promise<boolean> {
  sessions = loadSessions();
  activeIndex = loadActiveIndex();
  const session = getActiveSession();
  if (!session?.refreshToken) return false;

  const pending = refreshPromises.get(session.userId);
  if (pending) return pending;

  const promise = refreshAccessToken(session.userId, session.refreshToken).finally(() => {
    refreshPromises.delete(session.userId);
  });
  refreshPromises.set(session.userId, promise);
  return promise;
}

async function fetchMe(jwt: string): Promise<Response | null> {
  try {
    return await fetch(`${API_BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${jwt}` },
    });
  } catch {
    return null;
  }
}

export async function checkStoredSession(index: number): Promise<User | null> {
  sessions = loadSessions();
  const target = sessions[index];
  if (!target) return null;

  if (!target.jwt || isTokenExpiringSoon(target.jwt)) {
    if (!target.refreshToken || !(await refreshAccessToken(target.userId, target.refreshToken))) {
      return null;
    }
  }

  let current = loadSessions().find((session) => session.userId === target.userId);
  if (!current?.jwt) return null;

  let res = await fetchMe(current.jwt);
  if (!res) return null;
  if (res.status === HTTP_STATUS.UNAUTHORIZED && current.refreshToken) {
    if (!(await refreshAccessToken(target.userId, current.refreshToken))) return null;
    current = loadSessions().find((session) => session.userId === target.userId);
    if (!current?.jwt) return null;
    res = await fetchMe(current.jwt);
    if (!res) return null;
  }
  if (!res.ok) return null;
  return (await res.json()) as User;
}

const checkAndRefreshToken = async () => {
  const token = getCurrentAccessToken();
  const refresh = getCurrentRefreshToken();
  if (!token || !refresh) return;
  if (isTokenExpiringSoon(token, TOKEN_PROACTIVE_REFRESH_SECONDS)) {
    await ensureValidToken();
  }
};

window.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    checkAndRefreshToken();
  }
});

window.addEventListener('focus', () => {
  checkAndRefreshToken();
});

setInterval(() => {
  checkAndRefreshToken();
}, TOKEN_CHECK_INTERVAL_MS);

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function redirectToExpiredLogin() {
  const redirect = window.location.pathname + window.location.search;
  window.location.assign(`/login?reason=session_expired&redirect=${encodeURIComponent(redirect)}`);
}

async function fetchWithAuth(
  path: string,
  options: RequestInit,
  headers: Record<string, string>,
): Promise<{ res: Response; redirected: boolean }> {
  let token = getCurrentAccessToken();
  const refreshToken = getCurrentRefreshToken();

  if (token && refreshToken && isTokenExpiringSoon(token)) {
    await ensureValidToken();
    token = getCurrentAccessToken();
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let res = await fetch(`${API_BASE}/api${path}`, { ...options, headers });

  if (res.status === HTTP_STATUS.UNAUTHORIZED && getCurrentRefreshToken()) {
    const refreshed = await ensureValidToken();
    if (refreshed) {
      headers['Authorization'] = `Bearer ${getCurrentAccessToken()}`;
      res = await fetch(`${API_BASE}/api${path}`, { ...options, headers });
    } else if (!getCurrentAccessToken()) {
      redirectToExpiredLogin();
      return { res, redirected: true };
    }
  }

  return { res, redirected: false };
}

export async function apiBlob(path: string): Promise<Blob> {
  const { res, redirected } = await fetchWithAuth(path, {}, {});
  if (redirected) {
    throw new ApiError('セッションの有効期限が切れました', HTTP_STATUS.UNAUTHORIZED);
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const message = (data as { error?: string })?.error || `API error: ${res.status}`;
    throw new ApiError(message, res.status);
  }

  return res.blob();
}

export async function api<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string>),
  };
  const { res, redirected } = await fetchWithAuth(path, options, headers);
  if (redirected) {
    return {} as T;
  }

  if (res.status === HTTP_STATUS.NO_CONTENT || res.headers.get('content-length') === '0') {
    return {} as T;
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const message = (data as { error?: string })?.error || `API error: ${res.status}`;
    throw new ApiError(message, res.status);
  }

  return data as T;
}
