import { afterEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { platformLookupPool } from "./platform-db";

const fallback = { name: "service-database" } as unknown as Pool;

afterEach(async () => {
  await global.__pgPlatformPool?.end().catch(() => undefined);
  global.__pgPlatformPool = undefined;
  global.__pgPlatformPoolUrl = undefined;
});

describe("platform lookup connection", () => {
  it("uses the service database when PLATFORM_DATABASE_URL is not set", () => {
    expect(platformLookupPool(fallback, {})).toBe(fallback);
    expect(platformLookupPool(fallback, { PLATFORM_DATABASE_URL: "  " })).toBe(fallback);
  });

  it("uses the platform database when PLATFORM_DATABASE_URL is set and reuses the pool", () => {
    const env = { PLATFORM_DATABASE_URL: "postgres://platform_reader@127.0.0.1:1/appatlas" };
    const first = platformLookupPool(fallback, env);
    expect(first).not.toBe(fallback);
    expect(platformLookupPool(fallback, env)).toBe(first);
    const other = platformLookupPool(fallback, { PLATFORM_DATABASE_URL: "postgres://platform_reader@127.0.0.1:1/globex" });
    expect(other).not.toBe(first);
  });
});
