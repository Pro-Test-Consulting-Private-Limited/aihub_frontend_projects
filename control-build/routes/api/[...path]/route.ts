import { NextRequest } from "next/server";
import { proxyControl } from "@/app/lib/control-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path: string[] }> };

/** Browser path /control/api/<path>, forwarded to platform-api in control mode. */
async function handle(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  return proxyControl(req, (path || []).join("/"));
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
