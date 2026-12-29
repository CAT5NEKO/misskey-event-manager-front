import type { Context } from "@netlify/edge-functions";

const MANAGED_PATTERNS: RegExp[] = [
  /<title>[\s\S]*?<\/title>/gi,
  /<meta\s+[^>]*property="og:[^"]*"[^>]*>/gi,
  /<meta\s+[^>]*name="(?:twitter:card|description|theme-color|app-logo|app-accent)"[^>]*>/gi,
  /<link\s+[^>]*rel="(?:icon|apple-touch-icon|manifest|preload)"[^>]*>/gi,
  /<link\s+[^>]*href="\/branding\/theme\.css[^"]*"[^>]*>/gi,
];

export function injectHead(html: string, fragment: string): string {
  let cleaned = html;
  for (const pattern of MANAGED_PATTERNS) {
    cleaned = cleaned.replace(pattern, "");
  }
  const headIndex = cleaned.toLowerCase().indexOf("</head>");
  if (headIndex >= 0) {
    return cleaned.slice(0, headIndex) + fragment + "\n" + cleaned.slice(headIndex);
  }
  return fragment + cleaned;
}

export async function injectDocumentHead(req: Request, ctx: Context): Promise<Response | undefined> {
  if (req.method !== "GET") return undefined;
  const backend = Deno.env.get("BACKEND_PUBLIC_URL");
  if (!backend) return undefined;

  const res = await ctx.next();
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html")) return res;

  const url = new URL(req.url);
  const headTarget = new URL("/api/app/head", backend);
  let head = "";
  try {
    const headRes = await fetch(headTarget, {
      headers: {
        "X-Forwarded-Proto": url.protocol.replace(":", ""),
        "X-Forwarded-Host": url.host,
        Accept: "text/html",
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
  headers.delete("content-length");
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "no-cache");
  return new Response(injectHead(html, head), {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}
