import { useEffect, useSyncExternalStore } from 'react';
import { api } from '@shared/api/client';

export const DEFAULT_APP_NAME = 'miSchedule';

let appName = DEFAULT_APP_NAME;
let titleOverride: string | null = null;
let requestSeq = 0;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function resolveAppName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return DEFAULT_APP_NAME;
  }
  return trimmed;
}

function applyDocumentTitle() {
  if (typeof document === 'undefined') return;
  document.title = titleOverride ? `${titleOverride} - ${appName}` : appName;
}

function updateAppName(name: string) {
  const next = resolveAppName(name);
  if (next === appName) {
    applyDocumentTitle();
    return;
  }
  appName = next;
  applyDocumentTitle();
  notify();
}

export async function refreshAppName(): Promise<void> {
  const seq = ++requestSeq;
  try {
    const res = await api<{ name: string }>('/app/name');
    if (seq !== requestSeq) return;
    updateAppName(typeof res?.name === 'string' ? res.name : DEFAULT_APP_NAME);
  } catch {}
}

export function usePageTitle(title?: string | null) {
  useEffect(() => {
    const trimmed = title?.trim() ?? '';
    titleOverride = trimmed || null;
    applyDocumentTitle();
    return () => {
      titleOverride = null;
      applyDocumentTitle();
    };
  }, [title]);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return appName;
}

const loadPromise = refreshAppName();

export function useAppName(): string {
  void loadPromise;
  return useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT_APP_NAME);
}
