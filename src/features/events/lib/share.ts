import { INSTANCE_HINT_PARAMS, normalizeInstanceHost } from '@shared/lib/instanceHost';

const LOCAL_HOST_PATTERN = /^(localhost|127\.0\.0\.1)(?::\d+)?$/;

export function buildShareUrl(href: string, userHost: string | null): string {
  const url = new URL(href);
  url.searchParams.delete(INSTANCE_HINT_PARAMS.notification);
  url.searchParams.delete(INSTANCE_HINT_PARAMS.share);
  const host = userHost ? normalizeInstanceHost(userHost) : null;
  if (host) {
    url.searchParams.set(INSTANCE_HINT_PARAMS.share, host);
  }
  return url.toString();
}

export function buildMisskeyShareUrl(host: string, title: string, url: string): string | null {
  const normalizedHost = normalizeInstanceHost(host);
  if (!normalizedHost) return null;
  const scheme = LOCAL_HOST_PATTERN.test(normalizedHost) ? 'http' : 'https';
  const shareUrl = new URL(`${scheme}://${normalizedHost}/share`);
  shareUrl.searchParams.set('text', title);
  shareUrl.searchParams.set('url', url);
  return shareUrl.toString();
}
