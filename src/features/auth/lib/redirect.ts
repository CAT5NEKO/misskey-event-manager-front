import { STORAGE_KEYS } from '@shared/storage';

export const MIAUTH_REDIRECT_KEY = STORAGE_KEYS.MIAUTH_REDIRECT;

export function sanitizeInternalRedirect(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith('/') || value.startsWith('//')) return null;
  if (value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  if (decoded.startsWith('//') || decoded.includes('\\') || /[\u0000-\u001f\u007f]/.test(decoded)) {
    return null;
  }
  return value;
}
