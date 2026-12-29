import type { Config, Context } from '@netlify/edge-functions';

export const config: Config = {
  path: ['/branding/*', '/favicon.ico', '/manifest.json'],
};

export default async (req: Request, ctx: Context) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return undefined;
  const backend = Deno.env.get('BACKEND_PUBLIC_URL');
  if (!backend) return undefined;
  const url = new URL(req.url);
  const target = new URL(url.pathname + url.search, backend);
  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers: {
        Accept: req.headers.get('accept') ?? '*/*',
        'User-Agent': req.headers.get('user-agent') ?? '',
      },
    });
    const headers = new Headers();
    for (const name of ['content-type', 'cache-control', 'etag', 'last-modified']) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    });
  } catch {
    return ctx.next();
  }
};
