import { NextResponse } from "next/server";
import { rawPool } from "@/app/lib/db";
import { runtimeConfigFromEnv } from "@/app/lib/runtime-config";
import { resolveHostWorkspace, workspaceForHost } from "@/app/lib/workspace-context";

export const dynamic = "force-dynamic";

/** Runtime configuration for the browser. The workspace is selected by the request host. */
export async function GET(req: Request) {
  const host = req.headers.get("host") ?? "";
  const config = runtimeConfigFromEnv();
  let workspace: { id: string; slug: string; name: string } | null = null;
  try {
    const resolved = await resolveHostWorkspace(rawPool, host);
    const id = workspaceForHost(resolved, host);
    if (id) {
      workspace = resolved && resolved.id === id
        ? { id, slug: resolved.slug, name: resolved.name }
        : { id, slug: "pro-test", name: "Pro-Test" };
    }
  } catch {
    workspace = null;
  }
  if (!workspace) {
    return NextResponse.json({ error: "Unknown workspace host" }, { status: 404, headers: { "cache-control": "no-store" } });
  }
  return NextResponse.json({ ...config, workspace }, { headers: { "cache-control": "no-store" } });
}
