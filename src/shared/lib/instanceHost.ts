const MAX_HOST_LENGTH = 253;
const MAX_PORT = 65535;
const SCHEME_PREFIX = /^https?:\/\//i;
const FORBIDDEN_HOST_CHARS = /[\s\u0000-\u001f\u007f/\\?#@[\]]/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const HOST_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const NON_ASCII = /[^\x00-\x7f]/;
const DIGITS = /^\d+$/;
const DEFAULT_PORTS = new Set(['80', '443']);

export const INSTANCE_HINT_PARAMS = {
  notification: 'from',
  share: 'via',
} as const;

export function normalizeInstanceHost(raw: string): string | null {
  if (CONTROL_CHARS.test(raw)) return null;
  let value = raw.trim();
  if (!value) return null;
  if (SCHEME_PREFIX.test(value)) {
    value = value.replace(SCHEME_PREFIX, '');
  }
  value = value.replace(/\/+$/, '');
  if (!value || value.length > MAX_HOST_LENGTH) return null;
  if (FORBIDDEN_HOST_CHARS.test(value)) return null;

  let hostname = value;
  let port = '';
  const colonIndex = value.lastIndexOf(':');
  if (colonIndex >= 0) {
    if (value.indexOf(':') !== colonIndex) return null;
    hostname = value.slice(0, colonIndex);
    port = value.slice(colonIndex + 1);
    if (!hostname || !DIGITS.test(port)) return null;
    const portNumber = Number(port);
    if (portNumber < 1 || portNumber > MAX_PORT || port.startsWith('0')) return null;
  }

  if (NON_ASCII.test(hostname)) {
    try {
      hostname = new URL(`https://${hostname}`).hostname;
    } catch {
      return null;
    }
  }

  hostname = hostname.toLowerCase();
  if (!hostname || hostname.length > MAX_HOST_LENGTH || hostname.endsWith('.')) return null;
  if (hostname.split('.').some((label) => !HOST_LABEL.test(label))) return null;

  return port ? `${hostname}:${port}` : hostname;
}

export function canonicalInstanceHost(raw: string): string | null {
  const host = normalizeInstanceHost(raw);
  if (!host) return null;
  const colonIndex = host.lastIndexOf(':');
  if (colonIndex < 0) return host;
  const port = host.slice(colonIndex + 1);
  return DEFAULT_PORTS.has(port) ? host.slice(0, colonIndex) : host;
}

export function instanceHostsMatch(left: string, right: string): boolean {
  const normalizedLeft = canonicalInstanceHost(left);
  const normalizedRight = canonicalInstanceHost(right);
  return normalizedLeft !== null && normalizedLeft === normalizedRight;
}
