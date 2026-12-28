import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const localStorageData = new Map<string, string>();

function stubLocalStorage() {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => localStorageData.get(key) ?? null,
    setItem: (key: string, value: string) => {
      localStorageData.set(key, value);
    },
    removeItem: (key: string) => {
      localStorageData.delete(key);
    },
  });
}

function setSessions(hosts: string[]) {
  localStorageData.set(
    'miSchedule_sessions',
    JSON.stringify(hosts.map((host, index) => ({ userId: `u${index}`, host }))),
  );
}

describe('knownHosts', () => {
  beforeEach(() => {
    localStorageData.clear();
    stubLocalStorage();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-28T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('records normalized hosts with the most recent first and deduplicates', async () => {
    const { loadKnownHosts, recordKnownHost } = await import('./knownHosts');
    recordKnownHost('Example.COM');
    vi.setSystemTime(new Date('2026-12-28T00:01:00Z'));
    recordKnownHost('fedi.example');
    vi.setSystemTime(new Date('2026-12-28T00:02:00Z'));
    recordKnownHost('https://example.com/');

    expect(loadKnownHosts()).toEqual([
      { host: 'example.com', lastUsedAt: new Date('2026-12-28T00:02:00Z').getTime() },
      { host: 'fedi.example', lastUsedAt: new Date('2026-12-28T00:01:00Z').getTime() },
    ]);
  });

  it('ignores invalid hosts and keeps a bounded host list', async () => {
    const { loadKnownHosts, recordKnownHost } = await import('./knownHosts');
    recordKnownHost('bad host/path');
    for (let index = 0; index < 12; index += 1) {
      vi.setSystemTime(new Date(Date.UTC(2026, 11, 28, 0, index)));
      recordKnownHost(`host-${index}.example`);
    }

    const hosts = loadKnownHosts().map((entry) => entry.host);
    expect(hosts).toHaveLength(10);
    expect(hosts[0]).toBe('host-11.example');
    expect(hosts).not.toContain('host-0.example');
    expect(hosts).not.toContain('bad host/path');
  });

  it('seeds known hosts from existing sessions and tolerates corrupt storage', async () => {
    setSessions(['existing.example', 'BAD HOST']);
    localStorageData.set('miSchedule_known_hosts', '{broken');
    const { loadKnownHosts } = await import('./knownHosts');
    expect(loadKnownHosts()).toEqual([{ host: 'existing.example', lastUsedAt: 0 }]);

    localStorageData.set(
      'miSchedule_known_hosts',
      JSON.stringify([null, { host: 123 }, { host: 'valid.example', lastUsedAt: 'x' }, 'bad']),
    );
    const hosts = loadKnownHosts().map((entry) => entry.host);
    expect(hosts).toHaveLength(2);
    expect(new Set(hosts)).toEqual(new Set(['existing.example', 'valid.example']));
  });

  it('migrates existing session hosts into stored known hosts only once', async () => {
    const { migrateKnownHostsFromSessions, loadKnownHosts } = await import('./knownHosts');
    setSessions(['migrated.example', 'other.example']);
    migrateKnownHostsFromSessions(1234);

    const stored = JSON.parse(localStorageData.get('miSchedule_known_hosts') ?? '[]');
    expect(stored).toEqual([
      { host: 'migrated.example', lastUsedAt: 1234 },
      { host: 'other.example', lastUsedAt: 1234 },
    ]);

    migrateKnownHostsFromSessions(9999);
    expect(JSON.parse(localStorageData.get('miSchedule_known_hosts') ?? '[]')).toEqual(stored);
    expect(new Set(loadKnownHosts().map((entry) => entry.host))).toEqual(
      new Set(['migrated.example', 'other.example']),
    );
  });

  it('deduplicates default-port variants and keeps explicit non-default ports', async () => {
    const { loadKnownHosts, recordKnownHost } = await import('./knownHosts');
    recordKnownHost('example.com');
    vi.setSystemTime(new Date('2026-12-28T00:01:00Z'));
    recordKnownHost('example.com:443');
    recordKnownHost('example.com:8443');

    const hosts = loadKnownHosts();
    expect(hosts.map((entry) => entry.host)).toEqual(['example.com:8443', 'example.com:443']);
    expect(hosts[0].lastUsedAt).toBe(new Date('2026-12-28T00:01:00Z').getTime());
  });

  it('forgets a host only after explicit removal when no session remains', async () => {
    const { recordKnownHost, removeKnownHostIfUnused, loadKnownHosts } =
      await import('./knownHosts');
    recordKnownHost('first.example');
    vi.setSystemTime(new Date('2026-12-28T00:01:00Z'));
    recordKnownHost('second.example');
    setSessions(['first.example', 'second.example']);

    removeKnownHostIfUnused('first.example');
    expect(new Set(loadKnownHosts().map((entry) => entry.host))).toEqual(
      new Set(['first.example', 'second.example']),
    );

    setSessions(['second.example']);
    removeKnownHostIfUnused('first.example');
    expect(loadKnownHosts().map((entry) => entry.host)).toEqual(['second.example']);
  });
});
