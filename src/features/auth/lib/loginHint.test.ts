import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sessionStorageData = new Map<string, string>();
const replaceStateMock = vi.fn();

function stubBrowser() {
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => sessionStorageData.get(key) ?? null,
    setItem: (key: string, value: string) => {
      sessionStorageData.set(key, value);
    },
    removeItem: (key: string) => {
      sessionStorageData.delete(key);
    },
  });
  vi.stubGlobal('window', {
    location: { pathname: '/events/1', search: '', hash: '#section' },
    history: { state: { key: '1' }, replaceState: replaceStateMock },
  });
}

describe('loginHint', () => {
  beforeEach(() => {
    sessionStorageData.clear();
    replaceStateMock.mockReset();
    stubBrowser();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-28T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('stores normalized hints and rejects expired or malformed stored values', async () => {
    const { setPendingLoginHint, getPendingLoginHint } = await import('./loginHint');
    expect(setPendingLoginHint('Example.COM', 'notification')).toEqual({
      host: 'example.com',
      source: 'notification',
      createdAt: Date.now(),
    });
    expect(getPendingLoginHint()).toEqual({
      host: 'example.com',
      source: 'notification',
      createdAt: Date.now(),
    });

    vi.setSystemTime(new Date('2026-12-28T00:31:00Z'));
    expect(getPendingLoginHint()).toBeNull();
    expect(sessionStorageData.has('miSchedule_login_hint')).toBe(false);

    sessionStorageData.set('miSchedule_login_hint', JSON.stringify({ host: 1 }));
    expect(getPendingLoginHint()).toBeNull();
    sessionStorageData.set('miSchedule_login_hint', '{broken');
    expect(getPendingLoginHint()).toBeNull();
  });

  it('does not accept an invalid host', async () => {
    const { setPendingLoginHint } = await import('./loginHint');
    expect(setPendingLoginHint('google.com/path', 'share')).toBeNull();
    expect(sessionStorageData.size).toBe(0);
  });

  it('captures notification hints first, strips both hint params and preserves other params and hash', async () => {
    window.location.search = '?from=Example.COM&via=other.example&redirect=%2Fevents%2F1&add=1';
    const { consumeLoginHintFromLocation, getPendingLoginHint } = await import('./loginHint');
    expect(consumeLoginHintFromLocation()).toEqual({
      host: 'example.com',
      source: 'notification',
      createdAt: Date.now(),
    });
    expect(getPendingLoginHint()?.host).toBe('example.com');
    expect(replaceStateMock).toHaveBeenCalledWith(
      { key: '1' },
      '',
      '/events/1?redirect=%2Fevents%2F1&add=1#section',
    );
  });

  it('uses share hints when notification hint is absent', async () => {
    window.location.search = '?via=fedi.example';
    const { consumeLoginHintFromLocation, getPendingLoginHint } = await import('./loginHint');
    expect(consumeLoginHintFromLocation()?.source).toBe('share');
    expect(getPendingLoginHint()?.host).toBe('fedi.example');
    expect(replaceStateMock).toHaveBeenCalledWith({ key: '1' }, '', '/events/1#section');
  });

  it('ignores duplicate or invalid hints, strips params and clears stale hints', async () => {
    sessionStorageData.set(
      'miSchedule_login_hint',
      JSON.stringify({ host: 'old.example', source: 'share', createdAt: Date.now() }),
    );
    window.location.search = '?from=one.example&from=two.example&via=bad/path';
    const { consumeLoginHintFromLocation, getPendingLoginHint } = await import('./loginHint');
    expect(consumeLoginHintFromLocation()).toBeNull();
    expect(getPendingLoginHint()).toBeNull();
    expect(replaceStateMock).toHaveBeenCalledWith({ key: '1' }, '', '/events/1#section');
  });

  it('leaves unrelated navigation untouched', async () => {
    window.location.search = '?redirect=%2Fevents%2F1';
    const { consumeLoginHintFromLocation } = await import('./loginHint');
    expect(consumeLoginHintFromLocation()).toBeNull();
    expect(replaceStateMock).not.toHaveBeenCalled();
  });
});
