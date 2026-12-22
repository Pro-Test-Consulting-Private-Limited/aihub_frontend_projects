import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";

const query = vi.fn();
vi.mock("@/app/lib/db", () => ({
  rawPool: { query: (...args: unknown[]) => query(...args) },
  pool: { query: (...args: unknown[]) => query(...args) },
}));
vi.mock("@/app/lib/runtime-config", () => ({ runtimeValue: () => "" }));

import { can, legacyAuthEnabled, setPlatformKeysForTests, verifyRequestUser } from "./auth-server";
import { canManageProject } from "./project-access";
import { DEFAULT_WORKSPACE_ID } from "./workspace-context";

const WS_B = "00000000-0000-4000-8000-0000000000b2";
const SID = "22222222-2222-4222-8222-222222222222";

let pair: Awaited<ReturnType<typeof generateKeyPair>>;
let stranger: Awaited<ReturnType<typeof generateKeyPair>>;

async function platformToken(wid = DEFAULT_WORKSPACE_ID, key = pair.privateKey, exp = "15m") {
  return new SignJWT({ wid, sid: SID, rpv: 2 })
    .setProtectedHeader({ alg: "EdDSA" })
    .setSubject("11111111-1111-4111-8111-111111111111")
    .setIssuer("platform-api")
    .setAudience("aihub")
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(key);
}

function request(token: string, host = "localhost") {
  return new Request("http://localhost/api/projects", { headers: { authorization: `Bearer ${token}`, host } });
}

beforeEach(async () => {
  pair = await generateKeyPair("EdDSA", { crv: "Ed25519", extractable: true });
  stranger = await generateKeyPair("EdDSA", { crv: "Ed25519", extractable: true });
  setPlatformKeysForTests(createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), alg: "EdDSA" }] }));
  delete process.env.AUTH_LEGACY;
  vi.stubEnv("PLATFORM_DATABASE_URL", "");
  query.mockReset();
  query.mockImplementation(async (sql: string) => {
    const text = String(sql);
    if (text.includes("platform.workspace_domains")) return { rows: [] };
    if (text.includes("platform.auth_sessions")) return { rows: [{ id: SID }] };
    if (text.includes("platform.users_global")) return { rows: [{ legacy_user_id: "entra-oid-1", display_name: "Acme User", primary_email: "user@acme.example" }] };
    if (text.includes("platform.workspace_identities")) return { rows: [{ subject: "entra-oid-1" }] };
    if (text.includes("platform.role_assignments")) {
      return {
        rows: [
          { permission: "project.manage", scope: "workspace", project_id: null },
          { permission: "canvas.view", scope: "workspace", project_id: null },
        ],
      };
    }
    return { rows: [] };
  });
});

afterEach(() => {
  setPlatformKeysForTests(null);
  delete process.env.AUTH_LEGACY;
  vi.unstubAllEnvs();
});

describe("platform token verification in the frontend", () => {
  it("accepts a platform token and loads role permissions", async () => {
    const user = await verifyRequestUser(request(await platformToken()));
    expect(user).not.toBeNull();
    expect(user?.oid).toBe("entra-oid-1");
    expect(user?.platformUserId).toBe("11111111-1111-4111-8111-111111111111");
    expect(user?.workspaceId).toBe(DEFAULT_WORKSPACE_ID);
    expect(can(user, "project.manage")).toBe(true);
    expect(can(user, "canvas.view")).toBe(true);
    expect(can(user, "canvas.delete")).toBe(false);
  });

  it("rejects tokens for another workspace, another key, expired tokens and ended sessions", async () => {
    expect(await verifyRequestUser(request(await platformToken(WS_B)))).toBeNull();
    expect(await verifyRequestUser(request(await platformToken(DEFAULT_WORKSPACE_ID, stranger.privateKey)))).toBeNull();
    expect(await verifyRequestUser(request(await platformToken(DEFAULT_WORKSPACE_ID, pair.privateKey, "-1m")))).toBeNull();
    query.mockImplementation(async (sql: string) => (String(sql).includes("platform.workspace_domains") ? { rows: [] } : { rows: [] }));
    expect(await verifyRequestUser(request(await platformToken()))).toBeNull();
  });

  it("rejects requests without a token", async () => {
    expect(await verifyRequestUser(new Request("http://localhost/api/projects"))).toBeNull();
  });

  it("accepts platform tokens while AUTH_LEGACY=1 keeps Microsoft tokens during cutover", async () => {
    process.env.AUTH_LEGACY = "1";
    const user = await verifyRequestUser(request(await platformToken()));
    expect(user?.platformAuth).toBe(true);
    expect(user?.workspaceId).toBe(DEFAULT_WORKSPACE_ID);
    expect(await verifyRequestUser(request(await platformToken(WS_B)))).toBeNull();
  });

  it("uses legacy Entra verification only with AUTH_LEGACY=1", () => {
    expect(legacyAuthEnabled({})).toBe(false);
    expect(legacyAuthEnabled({ AUTH_LEGACY: "1" })).toBe(true);
  });
});

describe("project changes by permission", () => {
  it("lets a platform user with project.manage change a project owned by someone else", () => {
    const user = {
      oid: "manager",
      name: "",
      email: "",
      platformAuth: true,
      grants: [{ permission: "project.manage", scope: "workspace" as const }],
    };
    expect(canManageProject(user, "owner-1", new Set(), "42")).toBe(true);
  });

  it("refuses a platform user without project.manage on another owner's project", () => {
    const user = {
      oid: "viewer",
      name: "",
      email: "",
      platformAuth: true,
      grants: [{ permission: "canvas.view", scope: "workspace" as const }],
    };
    expect(canManageProject(user, "owner-1", new Set(), "42")).toBe(false);
  });

  it("lets the owner change the project through an earlier user id", () => {
    const user = { oid: "platform-id", name: "", email: "", platformAuth: true, aliases: ["platform-id", "old-oid"], grants: [] };
    expect(canManageProject(user, "old-oid", new Set(), "42")).toBe(true);
  });
});
