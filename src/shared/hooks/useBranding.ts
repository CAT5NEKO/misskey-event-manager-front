import { useSyncExternalStore } from 'react';
import { api, apiAssetUrl } from '@shared/api/client';
import {
  DEFAULT_ACCENT_COLOR,
  applyThemeToDocument,
  deriveTheme,
  normalizeAccentColor,
} from '@shared/lib/brandingColor';

export interface BrandingSnapshot {
  accentColor: string;
  logoUrl: string | null;
  hasCustomImage: boolean;
}

export interface BrandingConfigResponse {
  accent_color: string;
  has_custom_branding: boolean;
  icon_url: string;
  branding_version: string;
}

function readMeta(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const value = document.querySelector(`meta[name="${name}"]`)?.getAttribute('content');
  return value && value.trim() ? value.trim() : null;
}

function initialSnapshot(): BrandingSnapshot {
  const metaAccent = normalizeAccentColor(readMeta('app-accent') ?? '') ?? DEFAULT_ACCENT_COLOR;
  const metaLogo = readMeta('app-logo');
  return {
    accentColor: metaAccent,
    logoUrl: metaLogo,
    hasCustomImage: Boolean(metaLogo),
  };
}

let snapshot: BrandingSnapshot = initialSnapshot();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function updateSnapshot(next: BrandingSnapshot, applyTheme: boolean) {
  snapshot = next;
  if (applyTheme) {
    applyThemeToDocument(deriveTheme(next.accentColor));
  }
  notify();
}

export function applyBrandingSnapshot(next: {
  accentColor: string;
  logoUrl: string | null;
  hasCustomImage: boolean;
}) {
  updateSnapshot(
    {
      accentColor: normalizeAccentColor(next.accentColor) ?? DEFAULT_ACCENT_COLOR,
      logoUrl: next.logoUrl,
      hasCustomImage: next.hasCustomImage,
    },
    true,
  );
}

export async function refreshBranding(): Promise<void> {
  try {
    const res = await api<BrandingConfigResponse>('/app/config');
    const accentColor = normalizeAccentColor(res.accent_color) ?? DEFAULT_ACCENT_COLOR;
    const hasCustomImage = Boolean(res.has_custom_branding);
    const logoUrl = hasCustomImage && res.icon_url ? apiAssetUrl(res.icon_url) : null;
    updateSnapshot({ accentColor, logoUrl, hasCustomImage }, true);
  } catch {}
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return snapshot;
}

export function useBranding(): BrandingSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
