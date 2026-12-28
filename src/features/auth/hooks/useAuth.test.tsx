import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@shared/storage';

const fetchMock = vi.fn();

function storedSession(userId: string, host: string, token = `jwt-${userId}`) {
  return {
    userId,
    jwt: token,
    refreshToken: `refresh-${userId}`,
    name: userId,
    username: userId,
    host,
    isAdmin: false,
    avatarUrl: null,
  };
}

function userPayload(userId: string, host: string) {
  return {
    id: userId,
    misskey_user_id: `mid-${userId}`,
    misskey_username: userId,
    misskey_host: host,
    name: userId,
    avatar_url: null,
    is_admin: false,
    is_active: true,
    notify_on_event_day: true,
    bio: null,
    hide_past_events: false,
    last_login_at: null,
    created_at: '2026-12-28T00:00:00Z',
    updated_at: '2026-12-28T00:00:00Z',
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function loadAuth() {
  const module = await import('./useAuth');
  return {
    AuthProvider: module.AuthProvider,
    useAuth: module.useAuth,
  } satisfies typeof module;
}

describe('useAuth multi-account session handling', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    sessionStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('preserves other accounts when a login callback completes and records the host', async () => {
    localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify([storedSession('u1', 'a.example')]));
    localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, '0');
    sessionStorage.setItem(
      STORAGE_KEYS.LOGIN_HINT,
      JSON.stringify({ host: 'b.example', source: 'notification', createdAt: Date.now() }),
    );
    const userB = userPayload('u2', 'b.example');
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/auth/callback')) {
        return jsonResponse({
          jwt: 'jwt-u2',
          refresh_token: 'refresh-u2',
          user: userB,
        });
      }
      if (url.includes('/api/auth/me')) {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        if (headers.Authorization === 'Bearer jwt-u2') {
          return jsonResponse(userB);
        }
        return jsonResponse(userPayload('u1', 'a.example'));
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    const { AuthProvider, useAuth } = await loadAuth();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.handleCallback('session', 'csrf');
    });

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.SESSIONS) ?? '[]');
    expect(saved.map((session: { userId: string }) => session.userId)).toEqual(['u1', 'u2']);
    expect(localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION)).toBe('1');
    expect(result.current.user?.id).toBe('u2');
    expect(sessionStorage.getItem(STORAGE_KEYS.LOGIN_HINT)).toBeNull();
    const knownHosts = JSON.parse(localStorage.getItem(STORAGE_KEYS.KNOWN_HOSTS) ?? '[]');
    expect(knownHosts.map((entry: { host: string }) => entry.host)).toContain('b.example');
    expect(knownHosts.map((entry: { host: string }) => entry.host)).toContain('a.example');
  });

  it('activates a stored account without MiAuth and keeps the session list', async () => {
    localStorage.setItem(
      STORAGE_KEYS.SESSIONS,
      JSON.stringify([storedSession('u1', 'a.example'), storedSession('u2', 'b.example')]),
    );
    localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, '0');
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const authorization = headers.Authorization ?? '';
      if (url.includes('/api/auth/me')) {
        if (authorization === 'Bearer jwt-u2') {
          return jsonResponse(userPayload('u2', 'b.example'));
        }
        return jsonResponse(userPayload('u1', 'a.example'));
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    const { AuthProvider, useAuth } = await loadAuth();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    let activated = false;
    await act(async () => {
      activated = await result.current.activateAccount(1);
    });

    expect(activated).toBe(true);
    expect(result.current.user?.id).toBe('u2');
    expect(localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION)).toBe('1');
    expect(result.current.sessions.map((session) => session.userId)).toEqual(['u1', 'u2']);
  });

  it('falls back when a stored account is expired while keeping its known host', async () => {
    localStorage.setItem(
      STORAGE_KEYS.SESSIONS,
      JSON.stringify([storedSession('u1', 'a.example'), storedSession('u2', 'b.example')]),
    );
    localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, '0');
    localStorage.setItem(
      STORAGE_KEYS.KNOWN_HOSTS,
      JSON.stringify([
        { host: 'a.example', lastUsedAt: 1 },
        { host: 'b.example', lastUsedAt: 2 },
      ]),
    );
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const authorization = headers.Authorization ?? '';
      if (url.includes('/api/auth/refresh')) {
        return jsonResponse({ error: 'forbidden' }, 403);
      }
      if (url.includes('/api/auth/me')) {
        if (authorization === 'Bearer jwt-u2') {
          return jsonResponse({ error: 'expired' }, 401);
        }
        return jsonResponse(userPayload('u1', 'a.example'));
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    const { AuthProvider, useAuth } = await loadAuth();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    let activated = true;
    await act(async () => {
      activated = await result.current.activateAccount(1);
    });

    expect(activated).toBe(false);
    expect(result.current.sessions.map((session) => session.userId)).toEqual(['u1']);
    const knownHosts = JSON.parse(localStorage.getItem(STORAGE_KEYS.KNOWN_HOSTS) ?? '[]');
    expect(new Set(knownHosts.map((entry: { host: string }) => entry.host))).toEqual(
      new Set(['a.example', 'b.example']),
    );
  });

  it('clears pending hints on successful authentication and logout', async () => {
    localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify([storedSession('u1', 'a.example')]));
    localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, '0');
    localStorage.setItem(
      STORAGE_KEYS.KNOWN_HOSTS,
      JSON.stringify([{ host: 'a.example', lastUsedAt: Date.now() }]),
    );
    sessionStorage.setItem(
      STORAGE_KEYS.LOGIN_HINT,
      JSON.stringify({ host: 'a.example', source: 'share', createdAt: Date.now() }),
    );
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/auth/me')) {
        return jsonResponse(userPayload('u1', 'a.example'));
      }
      if (url.includes('/api/auth/revoke')) {
        return jsonResponse({ ok: true });
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    const { AuthProvider, useAuth } = await loadAuth();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await waitFor(() => expect(sessionStorage.getItem(STORAGE_KEYS.LOGIN_HINT)).toBeNull());

    sessionStorage.setItem(
      STORAGE_KEYS.LOGIN_HINT,
      JSON.stringify({ host: 'a.example', source: 'notification', createdAt: Date.now() }),
    );
    await act(async () => {
      await result.current.logout();
    });

    expect(sessionStorage.getItem(STORAGE_KEYS.LOGIN_HINT)).toBeNull();
    expect(result.current.sessions).toEqual([]);
    const knownHosts = JSON.parse(localStorage.getItem(STORAGE_KEYS.KNOWN_HOSTS) ?? '[]');
    expect(knownHosts).toEqual([]);
  });
});
