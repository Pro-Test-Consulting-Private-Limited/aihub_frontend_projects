import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";
import { runtimeConfigFromEnv, serializeRuntimeConfig } from "./runtime-config";
import {
  clearHostCache,
  DEFAULT_WORKSPACE_ID,
  resolveHostWorkspace,
  runInWorkspace,
  scopedPool,
  withWorkspace,
  workspaceForHost,
} from "./workspace-context";

const WORKSPACE_B = "00000000-0000-4000-8000-0000000000b2";

function fakePool(domainRows: Record<string, unknown>[] = []) {
  const calls: { sql: string; values?: unknown[] }[] = [];
  const client = {
    query: async (sql: string, values?: unknown[]) => {
      calls.push({ sql, values });
      return { rows: [] };
    },
    release: () => undefined,
  };
  const pool = {
    query: async (sql: string, values?: unknown[]) => {
      calls.push({ sql, values });
      return { rows: sql.includes("workspace_domains") ? domainRows : [] };
    },
    connect: async () => client,
    end: async () => undefined,
  };
  return { pool: pool as unknown as Pool, calls };
}

afterEach(() => {
  clearHostCache();
  vi.unstubAllEnvs();
});

beforeEach(() => {
  vi.stubEnv("PLATFORM_DATABASE_URL", "");
});

describe("frontend workspace context", () => {
  it("runs queries in a transaction for the current workspace", async () => {
    const { pool, calls } = fakePool();
    await runInWorkspace(WORKSPACE_B, () => scopedPool(pool).query("select * from projects"));
    expect(calls.map((c) => c.sql)).toEqual([
      "BEGIN",
      "select set_config('app.workspace_id', $1, true)",
      "select * from projects",
      "COMMIT",
    ]);
    expect(calls[1].values).toEqual([WORKSPACE_B]);
  });

  it("withWorkspace commits and rolls back", async () => {
    const { pool, calls } = fakePool();
    await withWorkspace(pool, WORKSPACE_B, async (client) => {
      await client.query("select 1");
    });
    expect(calls.at(-1)?.sql).toBe("COMMIT");
    await expect(
      withWorkspace(pool, WORKSPACE_B, async () => {
        throw new Error("failed");
      }),
    ).rejects.toThrow("failed");
    expect(calls.at(-1)?.sql).toBe("ROLLBACK");
  });

  it("resolves the workspace registered for the host", async () => {
    const { pool } = fakePool([{ id: WORKSPACE_B, slug: "globex", name: "Globex", status: "active" }]);
    expect((await resolveHostWorkspace(pool, "globex.example.com:443"))?.name).toBe("Globex");
  });

  it("maps local hosts to the default workspace and rejects unknown hosts", () => {
    expect(workspaceForHost(null, "localhost:3000", {})).toBe(DEFAULT_WORKSPACE_ID);
    expect(workspaceForHost(null, "unknown.example.com", {})).toBeNull();
    expect(workspaceForHost({ id: WORKSPACE_B, slug: "globex", name: "Globex", status: "suspended" }, "globex.example.com", {})).toBeNull();
  });
});

describe("runtime configuration", () => {
  it("reads values from the runtime environment", () => {
    const config = runtimeConfigFromEnv({
      API_BASE_URL: "https://api.example.com/",
      NEXT_PUBLIC_API_BASE_URL: "https://old.example.com/",
      NEXT_PUBLIC_FIGMA_INTEGRATION: "1",
      MICROSOFT_ENTRA_CLIENT_ID: "client",
    });
    expect(config.apiBaseUrl).toBe("https://api.example.com/");
    expect(config.figmaIntegration).toBe(true);
    expect(config.entraClientId).toBe("client");
    expect(config.posturePreview).toBe(false);
  });

  it("escapes values embedded in the page", () => {
    const json = serializeRuntimeConfig(runtimeConfigFromEnv({ API_BASE_URL: "</script><script>alert(1)</script>" }));
    expect(json).not.toContain("</script>");
    expect(JSON.parse(json).apiBaseUrl).toBe("</script><script>alert(1)</script>");
  });
});
