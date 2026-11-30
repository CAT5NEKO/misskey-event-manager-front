import type { Context } from "@netlify/edge-functions";

export const config = { path: "/api/ogp/events/*" };

const UUID =
  /^\/api\/ogp\/events\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\/image$/;

export default async (req: Request, ctx: Context) => {
  const url = new URL(req.url);
  const match = url.pathname.match(UUID);
  if (!match) return ctx.next();

  const backend = Deno.env.get("BACKEND_PUBLIC_URL");
  if (!backend) return ctx.next();

  const target = new URL(`/api/ogp/events/${match[1]}/image`, backend);
  const upstream = await fetch(target.toString(), {
    method: "GET",
    headers: {
      Accept: req.headers.get("accept") ?? "*/*",
    },
  });
  if (!upstream.ok) {
    return new Response(null, { status: upstream.status });
  }

  const body = await upstream.arrayBuffer();
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? "image/jpeg",
      "Cache-Control":
        upstream.headers.get("cache-control") ?? "public, max-age=31536000, immutable",
    },
  });
};
