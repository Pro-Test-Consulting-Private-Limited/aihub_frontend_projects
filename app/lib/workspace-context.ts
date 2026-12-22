import { AsyncLocalStorage } from "node:async_hooks";
import type { Pool, PoolClient } from "pg";
import { platformLookupPool } from "./platform-db";

export const DEFAULT_WORKSPACE_ID = "00000000-0000-4000-8000-000000000001";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Context = { workspaceId: string; client?: PoolClient };
const storage = new AsyncLocalStorage<Context>();

export function isWorkspaceId(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function currentWorkspaceId(): string | undefined {
  return storage.getStore()?.workspaceId;
}

export function runInWorkspace<T>(workspaceId: string, fn: () => T): T {
  if (!isWorkspaceId(workspaceId)) throw new Error("workspaceId must be a UUID");
  return storage.run({ workspaceId }, fn);
}

/** Runs fn in a transaction with app.workspace_id set to workspaceId. */
export async function withWorkspace<T>(pool: Pool, workspaceId: string, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  if (!isWorkspaceId(workspaceId)) throw new Error("workspaceId must be a UUID");
  const existing = storage.getStore();
  if (existing?.client) {
    if (existing.workspaceId !== workspaceId) throw new Error("Cannot switch workspace inside an active workspace transaction");
    return fn(existing.client);
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("select set_config('app.workspace_id', $1, true)", [workspaceId]);
    const result = await storage.run({ workspaceId, client }, () => fn(client));
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export function normalizeHost(hostHeader: string | undefined | null): string {
  const raw = String(hostHeader ?? "").trim().toLowerCase();
  if (!raw) return "";
  if (raw.startsWith("[")) return raw.slice(1, raw.indexOf("]") === -1 ? undefined : raw.indexOf("]"));
  return raw.replace(/:\d+$/, "").replace(/\.$/, "");
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "host.docker.internal"]);

export type ResolvedWorkspace = { id: string; slug: string; name: string; status: string };

const cache = new Map<string, { value: ResolvedWorkspace | null; expires: number }>();

/** Workspace registered for a host in platform.workspace_domains. */
export async function resolveHostWorkspace(pool: Pool, hostHeader: string | undefined | null): Promise<ResolvedWorkspace | null> {
  const host = normalizeHost(hostHeader);
  if (!host) return null;
  const cached = cache.get(host);
  if (cached && cached.expires > Date.now()) return cached.value;
  let value: ResolvedWorkspace | null = null;
  try {
    const { rows } = await platformLookupPool(pool).query(
      `select w.id, w.slug, w.name, w.status
         from platform.workspace_domains d
         join platform.workspaces w on w.id = d.workspace_id
        where d.host = $1 and d.verified = true
        limit 1`,
      [host],
    );
    if (rows[0]) {
      value = { id: String(rows[0].id), slug: String(rows[0].slug), name: String(rows[0].name), status: String(rows[0].status) };
    }
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code !== "42P01" && code !== "3F000" && code !== "42501") throw err;
    return { id: DEFAULT_WORKSPACE_ID, slug: "pro-test", name: "Pro-Test", status: "active" };
  }
  cache.set(host, { value, expires: Date.now() + 30_000 });
  return value;
}

export function clearHostCache() {
  cache.clear();
}

export function workspaceForHost(
  resolved: ResolvedWorkspace | null,
  hostHeader: string | undefined | null,
  env: Record<string, string | undefined> = process.env,
): string | null {
  if (resolved) return resolved.status === "active" ? resolved.id : null;
  const host = normalizeHost(hostHeader);
  if (env.WORKSPACE_UNKNOWN_HOST === "reject") return null;
  if (!host || LOCAL_HOSTS.has(host) || env.WORKSPACE_UNKNOWN_HOST === "default") return DEFAULT_WORKSPACE_ID;
  return null;
}

/** Reads the host of the current Next.js request. Returns undefined outside a request. */
async function requestHost(): Promise<string | undefined> {
  try {
    const { headers } = await import("next/headers");
    const h = await headers();
    return h.get("host") ?? undefined;
  } catch {
    return undefined;
  }
}

/** Workspace for the current request, from its host. */
export async function requestWorkspaceId(pool: Pool): Promise<string | undefined> {
  const current = currentWorkspaceId();
  if (current) return current;
  const host = await requestHost();
  if (host === undefined) return undefined;
  const resolved = await resolveHostWorkspace(pool, host);
  return workspaceForHost(resolved, host) ?? undefined;
}

/** Name of the workspace selected by the request host. */
export async function workspaceNameForRequest(req: Request): Promise<string | null> {
  const { rawPool } = await import("./db");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    const resolved = await resolveHostWorkspace(rawPool, host);
    if (resolved) return resolved.name;
    const id = workspaceForHost(resolved, host);
    if (!id) return null;
    const { rows } = await platformLookupPool(rawPool).query("select name from platform.workspaces where id = $1", [id]);
    return rows[0]?.name ? String(rows[0].name) : id === DEFAULT_WORKSPACE_ID ? "Pro-Test" : null;
  } catch {
    return null;
  }
}

/**
 * Pool-like interface. Every query runs in a transaction whose app.workspace_id is the
 * workspace of the request host, so row level security limits it to that workspace.
 */
export function scopedPool(pool: Pool): Pool {
  async function query(...args: unknown[]) {
    const active = storage.getStore()?.client;
    if (active) return (active.query as (...a: unknown[]) => Promise<unknown>)(...args);
    if (typeof args[args.length - 1] === "function") return (pool.query as (...a: unknown[]) => Promise<unknown>)(...args);
    const workspaceId = await requestWorkspaceId(pool);
    const conn = await pool.connect();
    try {
      await conn.query("BEGIN");
      if (workspaceId && isWorkspaceId(workspaceId)) {
        await conn.query("select set_config('app.workspace_id', $1, true)", [workspaceId]);
      }
      const result = await (conn.query as (...a: unknown[]) => Promise<unknown>)(...args);
      await conn.query("COMMIT");
      return result;
    } catch (err) {
      await conn.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      conn.release();
    }
  }

  async function connect(...args: unknown[]) {
    if (typeof args[0] === "function") return (pool.connect as (...a: unknown[]) => unknown)(...args);
    const active = storage.getStore()?.client;
    if (active) return Object.assign(Object.create(active), { release: () => undefined }) as PoolClient;
    const workspaceId = await requestWorkspaceId(pool);
    const conn = await pool.connect();
    try {
      await conn.query("select set_config('app.workspace_id', $1, false)", [
        workspaceId && isWorkspaceId(workspaceId) ? workspaceId : "",
      ]);
    } catch (err) {
      conn.release();
      throw err;
    }
    const release = conn.release.bind(conn);
    let released = false;
    return Object.assign(Object.create(conn), {
      query: conn.query.bind(conn),
      release: (err?: Error | boolean) => {
        if (released) return;
        released = true;
        conn
          .query("select set_config('app.workspace_id', '', false)")
          .catch(() => undefined)
          .finally(() => release(err));
      },
    }) as PoolClient;
  }

  return Object.assign(Object.create(pool), { query, connect, end: () => pool.end(), raw: pool }) as Pool;
}
