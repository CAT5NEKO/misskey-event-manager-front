import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const storage = new Map<string, string>();
const fetchMock = vi.fn();
const assignMock = vi.fn();

function makeToken(exp: number): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ exp })}.sig`;
}

function setSession(token: string, refreshToken: string) {
  storage.set(
    'miSchedule_sessions',
    JSON.stringify([
      {
        userId: 'u1',
        jwt: token,
        refreshToken,
        name: 'user',
        username: 'user',
        host: 'localhost:3000',
        isAdmin: false,
        avatarUrl: null,
      },
    ]),
  );
  storage.set('miSchedule_active', '0');
}

describe('api client authorization', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    storage.clear();
    fetchMock.mockReset();
    assignMock.mockReset();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    });
    vi.stubGlobal('window', {
      addEventListener: vi.fn(),
      location: { pathname: '/events/1', search: '?tab=x', assign: assignMock },
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('retries through refresh and uses the new token for api', async () => {
    const oldToken = makeToken(Math.floor(Date.now() / 1000) + 3600);
    const newToken = makeToken(Math.floor(Date.now() / 1000) + 7200);
    setSession(oldToken, 'refresh-1');
    fetchMock
      .mockResolvedValueOnce(new Response('{"error":"expired"}', { status: 401 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ jwt: newToken, refresh_token: 'refresh-2' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    const { api } = await import('./client');
    await expect(api<{ ok: boolean }>('/events/1')).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const retryCall = fetchMock.mock.calls[2];
    expect(retryCall[0]).toContain('/api/events/1');
    expect((retryCall[1] as RequestInit).headers).toMatchObject({
      Authorization: `Bearer ${newToken}`,
    });
    const saved = JSON.parse(storage.get('miSchedule_sessions') ?? '[]');
    expect(saved[0].jwt).toBe(newToken);
    expect(saved[0].refreshToken).toBe('refresh-2');
  });

  it('throws ApiError for failed blob request and returns blob on success', async () => {
    const token = makeToken(Math.floor(Date.now() / 1000) + 3600);
    setSession(token, 'refresh-1');
    fetchMock.mockResolvedValueOnce(new Response('not found', { status: 404 }));
    const { apiBlob } = await import('./client');
    await expect(apiBlob('/events/1/image')).rejects.toMatchObject({ status: 404 });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      headers: { Authorization: `Bearer ${token}` },
    });

    fetchMock.mockResolvedValueOnce(new Response(new Blob(['image-bytes']), { status: 200 }));
    const blob = await apiBlob('/events/1/image');
    expect(await blob.text()).toBe('image-bytes');
  });

  it('redirects to login preserving the current path when refresh fails', async () => {
    const token = makeToken(Math.floor(Date.now() / 1000) + 3600);
    setSession(token, 'refresh-1');
    fetchMock
      .mockResolvedValueOnce(new Response('{"error":"expired"}', { status: 401 }))
      .mockResolvedValueOnce(new Response('forbidden', { status: 403 }));
    const { api } = await import('./client');
    await expect(api('/events/1')).resolves.toEqual({});
    expect(assignMock).toHaveBeenCalledWith(
      `/login?reason=session_expired&redirect=${encodeURIComponent('/events/1?tab=x')}`,
    );
  });

  it('checks a stored session without mutating the active session', async () => {
    const tokenA = makeToken(Math.floor(Date.now() / 1000) + 3600);
    const tokenB = makeToken(Math.floor(Date.now() / 1000) + 3600);
    storage.set(
      'miSchedule_sessions',
      JSON.stringify([
        {
          userId: 'u1',
          jwt: tokenA,
          refreshToken: 'refresh-a',
          name: 'user-a',
          username: 'user-a',
          host: 'a.example',
          isAdmin: false,
          avatarUrl: null,
        },
        {
          userId: 'u2',
          jwt: tokenB,
          refreshToken: 'refresh-b',
          name: 'user-b',
          username: 'user-b',
          host: 'b.example',
          isAdmin: false,
          avatarUrl: null,
        },
      ]),
    );
    storage.set('miSchedule_active', '1');
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 'u1', name: 'user-a', misskey_host: 'a.example' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const { checkStoredSession } = await import('./client');
    await expect(checkStoredSession(0)).resolves.toMatchObject({ id: 'u1' });
    expect(fetchMock.mock.calls[0][0]).toContain('/api/auth/me');
    expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toMatchObject({
      Authorization: `Bearer ${tokenA}`,
    });
    expect(storage.get('miSchedule_active')).toBe('1');
    expect(assignMock).not.toHaveBeenCalled();
  });

  it('refreshes an expiring stored session before checking it', async () => {
    const oldToken = makeToken(Math.floor(Date.now() / 1000) + 10);
    const newToken = makeToken(Math.floor(Date.now() / 1000) + 3600);
    setSession(oldToken, 'refresh-1');
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ jwt: newToken, refresh_token: 'refresh-2' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'u1', name: 'user', misskey_host: 'localhost:3000' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const { checkStoredSession } = await import('./client');
    await expect(checkStoredSession(0)).resolves.toMatchObject({ id: 'u1' });
    expect(fetchMock.mock.calls[0][0]).toContain('/api/auth/refresh');
    expect((fetchMock.mock.calls[1][1] as RequestInit).headers).toMatchObject({
      Authorization: `Bearer ${newToken}`,
    });
    const saved = JSON.parse(storage.get('miSchedule_sessions') ?? '[]');
    expect(saved[0]).toMatchObject({ jwt: newToken, refreshToken: 'refresh-2' });
    expect(assignMock).not.toHaveBeenCalled();
  });

  it('returns null for an expired stored session without redirecting and keeps other sessions', async () => {
    const token = makeToken(Math.floor(Date.now() / 1000) + 3600);
    storage.set(
      'miSchedule_sessions',
      JSON.stringify([
        {
          userId: 'u1',
          jwt: token,
          refreshToken: 'refresh-1',
          name: 'user-a',
          username: 'user-a',
          host: 'a.example',
          isAdmin: false,
          avatarUrl: null,
        },
        {
          userId: 'u2',
          jwt: token,
          refreshToken: 'refresh-2',
          name: 'user-b',
          username: 'user-b',
          host: 'b.example',
          isAdmin: false,
          avatarUrl: null,
        },
      ]),
    );
    storage.set('miSchedule_active', '1');
    fetchMock
      .mockResolvedValueOnce(new Response('{"error":"expired"}', { status: 401 }))
      .mockResolvedValueOnce(new Response('forbidden', { status: 403 }));

    const { checkStoredSession } = await import('./client');
    await expect(checkStoredSession(0)).resolves.toBeNull();
    expect(assignMock).not.toHaveBeenCalled();
    const saved = JSON.parse(storage.get('miSchedule_sessions') ?? '[]');
    expect(saved).toHaveLength(1);
    expect(saved[0].userId).toBe('u2');
  });

  it('returns null when a stored session check is forbidden and preserves the session', async () => {
    const token = makeToken(Math.floor(Date.now() / 1000) + 3600);
    setSession(token, 'refresh-1');
    fetchMock.mockResolvedValueOnce(new Response('{"error":"blocked"}', { status: 403 }));
    const { checkStoredSession } = await import('./client');
    await expect(checkStoredSession(0)).resolves.toBeNull();
    expect(assignMock).not.toHaveBeenCalled();
    const saved = JSON.parse(storage.get('miSchedule_sessions') ?? '[]');
    expect(saved).toHaveLength(1);
  });
});
