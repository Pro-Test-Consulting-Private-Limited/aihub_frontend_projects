import { beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();
const verifyRequestUser = vi.fn();

vi.mock("@/app/lib/db", () => ({ pool: { query: (...args: unknown[]) => query(...args) } }));
vi.mock("@/app/lib/auth-server", () => ({ verifyRequestUser: (...args: unknown[]) => verifyRequestUser(...args) }));

import { GET } from "./route";
import { DELETE, PATCH } from "./[id]/route";
import { canManageProject } from "@/app/lib/project-access";

const owner = { oid: "owner-1", name: "Owner", email: "owner@example.com" };
const other = { oid: "other-1", name: "Other", email: "other@example.com" };
const context = { params: Promise.resolve({ id: "42" }) };

function request(method: string, body?: unknown) {
  return new Request("http://localhost/api/projects/42", {
    method,
    headers: { "content-type": "application/json", authorization: "Bearer test" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  query.mockReset();
  verifyRequestUser.mockReset();
  delete process.env.PROJECT_ADMIN_OIDS;
});

describe("GET /api/projects", () => {
  it("requires a verified user", async () => {
    verifyRequestUser.mockResolvedValue(null);
    const res = await GET(request("GET"));
    expect(res.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it("returns projects for a verified user", async () => {
    verifyRequestUser.mockResolvedValue(owner);
    query.mockResolvedValue({ rows: [{ id: 42, name: "Acme Corp" }] });
    const res = await GET(request("GET"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ id: 42, name: "Acme Corp" }]);
  });
});

describe("PATCH and DELETE /api/projects/:id", () => {
  it("rejects unauthenticated changes", async () => {
    verifyRequestUser.mockResolvedValue(null);
    expect((await PATCH(request("PATCH", { name: "x" }), context)).status).toBe(401);
    expect((await DELETE(request("DELETE"), context)).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it("returns 403 when the caller is neither the owner nor a project administrator", async () => {
    verifyRequestUser.mockResolvedValue(other);
    query.mockResolvedValue({ rows: [{ owner_oid: owner.oid }] });
    expect((await PATCH(request("PATCH", { name: "x" }), context)).status).toBe(403);
    expect((await DELETE(request("DELETE"), context)).status).toBe(403);
    expect(query.mock.calls.every(([sql]) => String(sql).startsWith("SELECT"))).toBe(true);
  });

  it("lets the owner update and delete the project", async () => {
    verifyRequestUser.mockResolvedValue(owner);
    query.mockImplementation(async (sql: string) =>
      String(sql).startsWith("SELECT") ? { rows: [{ owner_oid: owner.oid }] } : { rows: [], rowCount: 1 },
    );
    expect((await PATCH(request("PATCH", { name: "Globex" }), context)).status).toBe(200);
    expect((await DELETE(request("DELETE"), context)).status).toBe(200);
    expect(query.mock.calls.some(([sql]) => String(sql).startsWith("UPDATE"))).toBe(true);
    expect(query.mock.calls.some(([sql]) => String(sql).startsWith("DELETE"))).toBe(true);
  });

  it("lets a project administrator listed in PROJECT_ADMIN_OIDS change another owner's project", async () => {
    process.env.PROJECT_ADMIN_OIDS = `someone, ${other.oid}`;
    verifyRequestUser.mockResolvedValue(other);
    query.mockImplementation(async (sql: string) =>
      String(sql).startsWith("SELECT") ? { rows: [{ owner_oid: owner.oid }] } : { rows: [], rowCount: 1 },
    );
    expect((await PATCH(request("PATCH", { name: "Acme Corp" }), context)).status).toBe(200);
    expect((await DELETE(request("DELETE"), context)).status).toBe(200);
  });

  it("returns 404 for a missing project", async () => {
    verifyRequestUser.mockResolvedValue(owner);
    query.mockResolvedValue({ rows: [] });
    expect((await DELETE(request("DELETE"), context)).status).toBe(404);
  });
});

describe("canManageProject", () => {
  it("does not treat a missing owner as permission", () => {
    expect(canManageProject(other, null, new Set())).toBe(false);
    expect(canManageProject(other, "", new Set())).toBe(false);
  });
});
