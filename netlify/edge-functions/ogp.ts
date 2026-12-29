import type { Context } from "@netlify/edge-functions";

const UUID = /^\/events\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\/?$/;

const BOT_UA =
  /twitterbot|facebookexternalhit|mastodon|misskey|mstdn|summaly|line|slackbot|discordbot|telegrambot|whatsapp|skypeuripreview|pinterest|linkedinbot|googlebot|bingbot|duckduckbot|applebot|yandex|baiduspider|preview|bot|crawler|spider|checker|curl|wget|node|python/i;

const BROWSER_UA = /mozilla|chrome|safari|firefox|edge|opera|mobile|iphone|android/i;

function isOgpCrawler(req: Request): boolean {
  const ua = (req.headers.get("user-agent") ?? "").toLowerCase();
  if (BOT_UA.test(ua)) return true;
  const browserNav = req.headers.get("sec-fetch-dest") === "document" && BROWSER_UA.test(ua);
  return !browserNav;
}

export default async (req: Request, ctx: Context) => {
  if (req.method !== "GET") return undefined;
  const url = new URL(req.url);
  const match = url.pathname.match(UUID);
  if (!match) return undefined;
  if (!isOgpCrawler(req)) return undefined;

  const backend = Deno.env.get("BACKEND_PUBLIC_URL");
  if (!backend) return undefined;

  const target = new URL(`/public/events/${match[1]}`, backend);
  try {
    const upstream = await fetch(target, {
      method: "GET",
      headers: {
        "X-Forwarded-Proto": url.protocol.replace(":", ""),
        "X-Forwarded-Host": url.host,
        Accept: req.headers.get("accept") ?? "*/*",
        "User-Agent": req.headers.get("user-agent") ?? "",
      },
    });
    if (!upstream.ok) return undefined;
    const html = await upstream.text();
    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-cache",
        "X-OGP-Edge-Function": "active",
      },
    });
  } catch {
    return undefined;
  }
};
