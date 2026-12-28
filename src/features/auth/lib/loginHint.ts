import { INSTANCE_HINT_PARAMS, normalizeInstanceHost } from '@shared/lib/instanceHost';
import { STORAGE_KEYS } from '@shared/storage';

export type LoginHintSource = 'notification' | 'share';

export interface LoginHint {
  host: string;
  source: LoginHintSource;
  createdAt: number;
}

const LOGIN_HINT_TTL_MS = 30 * 60 * 1000;
const HINT_SOURCES: readonly LoginHintSource[] = ['notification', 'share'];

function isLoginHintSource(value: unknown): value is LoginHintSource {
  return typeof value === 'string' && HINT_SOURCES.includes(value as LoginHintSource);
}

export function setPendingLoginHint(
  rawHost: string,
  source: LoginHintSource,
  now = Date.now(),
): LoginHint | null {
  const host = normalizeInstanceHost(rawHost);
  if (!host) return null;
  const hint: LoginHint = { host, source, createdAt: now };
  try {
    sessionStorage.setItem(STORAGE_KEYS.LOGIN_HINT, JSON.stringify(hint));
  } catch {
    return null;
  }
  return hint;
}

export function clearPendingLoginHint(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEYS.LOGIN_HINT);
  } catch {}
}

export function getPendingLoginHint(now = Date.now()): LoginHint | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.LOGIN_HINT);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      clearPendingLoginHint();
      return null;
    }
    const candidate = parsed as { host?: unknown; source?: unknown; createdAt?: unknown };
    const host = typeof candidate.host === 'string' ? normalizeInstanceHost(candidate.host) : null;
    if (
      !host ||
      !isLoginHintSource(candidate.source) ||
      typeof candidate.createdAt !== 'number' ||
      !Number.isFinite(candidate.createdAt) ||
      candidate.createdAt > now ||
      now - candidate.createdAt > LOGIN_HINT_TTL_MS
    ) {
      clearPendingLoginHint();
      return null;
    }
    return { host, source: candidate.source, createdAt: candidate.createdAt };
  } catch {
    clearPendingLoginHint();
    return null;
  }
}

function singleHintHost(params: URLSearchParams, name: string): string | null {
  const values = params.getAll(name);
  if (values.length !== 1) return null;
  return normalizeInstanceHost(values[0]);
}

export function consumeLoginHintFromLocation(): LoginHint | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const fromValues = params.getAll(INSTANCE_HINT_PARAMS.notification);
  const viaValues = params.getAll(INSTANCE_HINT_PARAMS.share);
  if (fromValues.length === 0 && viaValues.length === 0) return null;

  const notificationHost = singleHintHost(params, INSTANCE_HINT_PARAMS.notification);
  const shareHost = singleHintHost(params, INSTANCE_HINT_PARAMS.share);
  let hint: LoginHint | null = null;
  if (notificationHost) {
    hint = setPendingLoginHint(notificationHost, 'notification');
  } else if (shareHost) {
    hint = setPendingLoginHint(shareHost, 'share');
  } else {
    clearPendingLoginHint();
  }

  params.delete(INSTANCE_HINT_PARAMS.notification);
  params.delete(INSTANCE_HINT_PARAMS.share);
  const query = params.toString();
  const cleaned = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  try {
    window.history.replaceState(window.history.state, '', cleaned);
  } catch {}
  return hint;
}
