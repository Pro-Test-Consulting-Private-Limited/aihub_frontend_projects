import { Pool } from "pg";
import { scopedPool } from "./workspace-context";

declare global {
  // eslint-disable-next-line no-var
  var __pgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __pgScopedPool: Pool | undefined;
}

/** Unscoped pool. Used for schema statements and lookups in the platform schema. */
export const rawPool =
  global.__pgPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    // This Postgres server does not support SSL connections (confirmed via
    // psql connecting without sslmode). Do NOT set an `ssl` option here  - 
    // pg will attempt SSL negotiation and the server will reject it.
  });

/** Queries run with the workspace selected by the request host. */
export const pool = global.__pgScopedPool ?? scopedPool(rawPool);

if (process.env.NODE_ENV !== "production") {
  global.__pgPool = rawPool;
  global.__pgScopedPool = pool;
}

/**
 * Adds workspace_id and row level security to tables created by this app after the
 * platform migrations ran. Does nothing before those migrations exist.
 */
export async function applyWorkspaceScoping() {
  try {
    const { rows } = await rawPool.query(
      "select to_regprocedure('platform.apply_workspace_scoping(uuid)') is not null as present",
    );
    if (rows[0]?.present) await rawPool.query("select platform.apply_workspace_scoping()");
  } catch (err) {
    console.warn("workspace scoping", err instanceof Error ? err.message : err);
  }
}
