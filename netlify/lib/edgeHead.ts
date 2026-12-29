import type { Context } from '@netlify/edge-functions';
import { injectHead } from '../../src/shared/lib/headInjection.ts';

export async function injectDocumentHead(
  req: Request,
  ctx: Context,
): Promise<Response | undefined> {
  if (req.method !== 'GET') return undefined;
  const backend = Deno.env.get('BACKEND_PUBLIC_URL');
  if (!backend) return undefined;

  const res = await ctx.next();
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('text/html')) return res;

  const url = new URL(req.url);
  const headTarget = new URL('/api/app/head', backend);
  let head = '';
  try {
    const headRes = await fetch(headTarget, {
      headers: {
        'X-Forwarded-Proto': url.protocol.replace(':', ''),
        'X-Forwarded-Host': url.host,
        'X-Forwarded-Uri': url.pathname + url.search,
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(2000),
    });
    if (!headRes.ok) return res;
    head = await headRes.text();
  } catch {
    return res;
  }

  const html = await res.text();
  const headers = new Headers(res.headers);
  headers.delete('content-length');
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-cache');
  return new Response(injectHead(html, head), {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}
