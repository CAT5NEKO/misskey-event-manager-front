import type { Context } from "@netlify/edge-functions";
import { injectDocumentHead } from "../lib/edgeHead.ts";

export default async (req: Request, ctx: Context) => {
  if (req.method !== "GET") return undefined;
  return injectDocumentHead(req, ctx);
};
