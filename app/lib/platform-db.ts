import { Pool } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var __pgPlatformPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __pgPlatformPoolUrl: string | undefined;
}

/**
 * Connection to the database that holds the platform schema written by platform-api:
 * workspaces, domains, sessions, memberships and roles.
 *
 * The frontend keeps its projects in its own database, whose copy of the platform schema
 * does not receive new workspaces or sign-in sessions. PLATFORM_DATABASE_URL points at the
 * platform database. Without it, platform lookups use the service database.
 */
export function platformLookupPool(fallback: Pool, env: Record<string, string | undefined> = process.env): Pool {
  const url = env.PLATFORM_DATABASE_URL?.trim();
  if (!url) return fallback;
  if (!global.__pgPlatformPool || global.__pgPlatformPoolUrl !== url) {
    global.__pgPlatformPool?.end().catch(() => undefined);
    global.__pgPlatformPool = new Pool({ connectionString: url, max: 4 });
    global.__pgPlatformPoolUrl = url;
  }
  return global.__pgPlatformPool;
}
