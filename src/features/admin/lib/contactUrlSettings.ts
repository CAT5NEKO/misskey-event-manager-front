export const CONTACT_URL_SETTING_KEYS = {
  RESTRICT: 'contact_url.restrict_to_allowlist',
  ALLOWED_HOSTS: 'contact_url.allowed_hosts',
} as const;

export function isContactUrlSettingKey(key: string): boolean {
  return (
    key === CONTACT_URL_SETTING_KEYS.RESTRICT || key === CONTACT_URL_SETTING_KEYS.ALLOWED_HOSTS
  );
}

export type NormalizeHostResult = { ok: true; value: string } | { ok: false; message: string };

const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export function normalizeAllowedHostInput(raw: string): NormalizeHostResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, message: '許可ホストを入力してください' };
  if (/[\s/?#@:\\]/.test(trimmed)) {
    return { ok: false, message: '許可ホストの形式が不正です' };
  }
  let value = trimmed.toLowerCase();
  let wildcard = false;
  if (value.startsWith('*.')) {
    wildcard = true;
    value = value.slice(2);
  }
  value = value.replace(/\.$/, '');
  if (
    !value ||
    value.length > 253 ||
    !value.includes('.') ||
    IPV4_RE.test(value) ||
    value === 'localhost' ||
    value.endsWith('.localhost') ||
    value.endsWith('.local') ||
    value.endsWith('.internal')
  ) {
    return { ok: false, message: '許可ホストの形式が不正です' };
  }
  const labels = value.split('.');
  if (labels.some((label) => lengthInvalid(label) || !LABEL_RE.test(label))) {
    return { ok: false, message: '許可ホストの形式が不正です' };
  }
  if (wildcard && !value.includes('.')) {
    return { ok: false, message: '許可ホストの形式が不正です' };
  }
  return { ok: true, value: wildcard ? `*.${value}` : value };
}

function lengthInvalid(label: string): boolean {
  return label.length === 0 || label.length > 63;
}

export function parseStoredAllowedHosts(value: unknown): string[] {
  let parsed = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
}
