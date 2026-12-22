import { NextRequest } from "next/server";
import { proxyControl } from "@/app/lib/control-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path: string[] }> };

/** Branding requests from shared components, served by platform-api in control mode. */
async function handle(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  const joined = (path || []).join("/");
  if (req.method !== "GET" || joined !== "branding") return Response.json({ error: "Not found" }, { status: 404 });
  return proxyControl(req, "branding");
}

export { handle as GET, handle as POST };
