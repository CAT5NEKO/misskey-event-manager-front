import { STORAGE_KEYS } from '@shared/storage';
import {
  canonicalInstanceHost,
  instanceHostsMatch,
  normalizeInstanceHost,
} from '@shared/lib/instanceHost';

export interface KnownHostEntry {
  host: string;
  lastUsedAt: number;
}

const MAX_KNOWN_HOSTS = 10;

function readJsonArray(key: string): unknown[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readStoredKnownHosts(): KnownHostEntry[] {
  const entries = new Map<string, KnownHostEntry>();
  for (const value of readJsonArray(STORAGE_KEYS.KNOWN_HOSTS)) {
    if (typeof value !== 'object' || value === null) continue;
    const candidate = value as { host?: unknown; lastUsedAt?: unknown };
    if (typeof candidate.host !== 'string') continue;
    const host = normalizeInstanceHost(candidate.host);
    const canonicalHost = host ? canonicalInstanceHost(host) : null;
    if (!host || !canonicalHost) continue;
    const lastUsedAt =
      typeof candidate.lastUsedAt === 'number' && Number.isFinite(candidate.lastUsedAt)
        ? candidate.lastUsedAt
        : 0;
    const existing = entries.get(canonicalHost);
    if (!existing || lastUsedAt > existing.lastUsedAt) {
      entries.set(canonicalHost, { host, lastUsedAt });
    }
  }
  return [...entries.values()];
}

function readSessionHosts(): string[] {
  const hosts: string[] = [];
  for (const value of readJsonArray(STORAGE_KEYS.SESSIONS)) {
    if (typeof value !== 'object' || value === null) continue;
    const hostValue = (value as { host?: unknown }).host;
    if (typeof hostValue !== 'string') continue;
    const host = normalizeInstanceHost(hostValue);
    if (host) hosts.push(host);
  }
  return hosts;
}

function writeKnownHosts(entries: KnownHostEntry[]): void {
  try {
    localStorage.setItem(
      STORAGE_KEYS.KNOWN_HOSTS,
      JSON.stringify(entries.slice(0, MAX_KNOWN_HOSTS)),
    );
  } catch {}
}

function sortKnownHosts(entries: KnownHostEntry[]): KnownHostEntry[] {
  return [...entries].sort((a, b) => b.lastUsedAt - a.lastUsedAt);
}

export function loadKnownHosts(): KnownHostEntry[] {
  const entries = new Map<string, KnownHostEntry>();
  for (const entry of readStoredKnownHosts()) {
    const key = canonicalInstanceHost(entry.host) ?? entry.host;
    entries.set(key, entry);
  }
  for (const host of readSessionHosts()) {
    const key = canonicalInstanceHost(host) ?? host;
    if (!entries.has(key)) {
      entries.set(key, { host, lastUsedAt: 0 });
    }
  }
  return sortKnownHosts([...entries.values()]);
}

export function migrateKnownHostsFromSessions(now = Date.now()): void {
  const stored = readStoredKnownHosts();
  const known = new Set(stored.map((entry) => canonicalInstanceHost(entry.host) ?? entry.host));
  let changed = false;
  for (const host of readSessionHosts()) {
    const key = canonicalInstanceHost(host) ?? host;
    if (!known.has(key)) {
      stored.push({ host, lastUsedAt: now });
      known.add(key);
      changed = true;
    }
  }
  if (changed) {
    writeKnownHosts(sortKnownHosts(stored));
  }
}

export function recordKnownHost(rawHost: string): void {
  const host = normalizeInstanceHost(rawHost);
  if (!host) return;
  const entries = loadKnownHosts().filter((entry) => !instanceHostsMatch(entry.host, host));
  entries.unshift({ host, lastUsedAt: Date.now() });
  writeKnownHosts(entries);
}

export function removeKnownHostIfUnused(rawHost: string): void {
  const host = normalizeInstanceHost(rawHost);
  if (!host) return;
  if (readSessionHosts().some((sessionHost) => instanceHostsMatch(sessionHost, host))) {
    return;
  }
  writeKnownHosts(readStoredKnownHosts().filter((entry) => !instanceHostsMatch(entry.host, host)));
}
