import { describe, expect, it } from "vitest";
import { isAllowedPlatformPath, proxyToPlatform, rewriteSetCookie, upstreamHeaders } from "./platform-proxy";

describe("platform proxy", () => {
  it("forwards only platform auth, workspace and branding paths", () => {
    expect(isAllowedPlatformPath("/auth/methods")).toBe(true);
    expect(isAllowedPlatformPath("/api/workspace/members")).toBe(true);
    expect(isAllowedPlatformPath("/branding")).toBe(true);
    expect(isAllowedPlatformPath("/branding/assets/logo_light")).toBe(true);
    expect(isAllowedPlatformPath("/api/internal/model-config")).toBe(false);
    expect(isAllowedPlatformPath("/auth/../api/internal/usage-events")).toBe(false);
  });

  it("keeps the refresh cookie on the proxy path and host-only", () => {
    const cookie = rewriteSetCookie("aihub_refresh=abc; Path=/auth; HttpOnly; SameSite=Lax; Max-Age=100; Secure");
    expect(cookie).toContain("Path=/platform/auth");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).not.toMatch(/Domain=/);
    expect(rewriteSetCookie("aihub_refresh=abc; Path=/auth; HttpOnly; Secure", false)).not.toContain("Secure");
  });

  it("passes the workspace host, token and cookie to platform-api", async () => {
    let seenUrl = "";
    let seenHeaders: Headers | undefined;
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      seenUrl = String(url);
      seenHeaders = init?.headers as Headers;
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: [
          ["content-type", "application/json"],
          ["set-cookie", "aihub_refresh=xyz; Path=/auth; HttpOnly; SameSite=Lax; Secure"],
        ],
      });
    }) as unknown as typeof fetch;
    const req = new Request("https://globex.example.com/platform/auth/refresh?x=1", {
      method: "POST",
      headers: { host: "globex.example.com", authorization: "Bearer token", cookie: "aihub_refresh=old", "x-forwarded-proto": "https" },
    });
    const res = await proxyToPlatform(req, "/auth/refresh", { fetchImpl, env: { PLATFORM_API_URL: "http://platform-api:4700" } });
    expect(seenUrl).toBe("http://platform-api:4700/auth/refresh?x=1");
    expect(seenHeaders?.get("x-forwarded-host")).toBe("globex.example.com");
    expect(seenHeaders?.get("authorization")).toBe("Bearer token");
    expect(seenHeaders?.get("cookie")).toBe("aihub_refresh=old");
    expect(res.headers.get("set-cookie")).toContain("Path=/platform/auth");
    expect(res.status).toBe(200);
  });

  it("ignores a forwarded host sent by the browser when the request host is known", () => {
    const headers = upstreamHeaders(new Request("http://acme.example.com/platform/branding", { headers: { host: "acme.example.com", "x-forwarded-host": "acme.example.com" } }));
    expect(headers.get("x-forwarded-host")).toBe("acme.example.com");
  });

  it("keeps control panel paths and the staff cookie away from workspace services", () => {
    expect(isAllowedPlatformPath("/control/auth/login")).toBe(false);
    expect(isAllowedPlatformPath("/api/control/customers")).toBe(false);
    const headers = upstreamHeaders(
      new Request("http://acme.example.com/platform/api/workspace", {
        headers: { cookie: "__Secure-control_session=staff-token; aihub_refresh=old; control_session=legacy", "x-control-request": "1" },
      }),
    );
    expect(headers.get("cookie")).toBe("aihub_refresh=old");
    expect(headers.get("x-control-request")).toBeNull();
  });

  it("refuses internal paths", async () => {
    const res = await proxyToPlatform(new Request("http://acme.example.com/platform/api/internal/usage-events", { method: "POST" }), "/api/internal/usage-events");
    expect(res.status).toBe(404);
  });
});
