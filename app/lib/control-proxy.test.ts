import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { CONTROL_SECURITY_HEADERS, controlUpstreamHeaders, controlUpstreamPath, proxyControl } from "./control-proxy";

describe("control panel proxy", () => {
  it("forwards only control paths", () => {
    expect(controlUpstreamPath("api/control/customers")).toBe("/api/control/customers");
    expect(controlUpstreamPath("control/auth/login")).toBe("/control/auth/login");
    expect(controlUpstreamPath("api/control/operations/logs/stream")).toBe("/api/control/operations/logs/stream");
    expect(controlUpstreamPath("branding")).toBe("/branding");
    expect(controlUpstreamPath("api/workspace")).toBeNull();
    expect(controlUpstreamPath("auth/me")).toBeNull();
    expect(controlUpstreamPath("api/internal/usage-events")).toBeNull();
    expect(controlUpstreamPath("api/control/../workspace")).toBeNull();
  });

  it("passes the origin, the control request header and the staff cookie, and drops workspace tokens", () => {
    const headers = controlUpstreamHeaders(
      new Request("https://ai-hub.example.com/control/api/api/control/workspaces", {
        method: "POST",
        headers: {
          origin: "https://ai-hub.example.com",
          "x-control-request": "1",
          cookie: "__Secure-control_session=staff",
          authorization: "Bearer workspace-token",
        },
      }),
    );
    expect(headers.get("origin")).toBe("https://ai-hub.example.com");
    expect(headers.get("x-control-request")).toBe("1");
    expect(headers.get("cookie")).toBe("__Secure-control_session=staff");
    expect(headers.get("authorization")).toBeNull();
  });

  it("forwards to the control API and adds the control security headers", async () => {
    let seen = "";
    const fetchImpl = (async (url: string) => {
      seen = String(url);
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: [["content-type", "application/json"], ["set-cookie", "__Secure-control_session=abc; Path=/control; HttpOnly; Secure; SameSite=Strict"]],
      });
    }) as unknown as typeof fetch;
    const res = await proxyControl(new Request("https://ai-hub.example.com/control/api/api/control/customers?x=1"), "api/control/customers", {
      fetchImpl,
      env: { PLATFORM_API_URL: "http://platform-control:4700" },
    });
    expect(seen).toBe("http://platform-control:4700/api/control/customers?x=1");
    expect(res.headers.get("set-cookie")).toContain("Path=/control");
    expect(res.headers.get("content-security-policy")).toBe(CONTROL_SECURITY_HEADERS["content-security-policy"]);
    expect(CONTROL_SECURITY_HEADERS["content-security-policy"]).toContain("script-src 'self';");
    expect(CONTROL_SECURITY_HEADERS["content-security-policy"]).not.toContain("unsafe-inline'; script");
    const refused = await proxyControl(new Request("https://ai-hub.example.com/control/api/api/workspace"), "api/workspace", { fetchImpl });
    expect(refused.status).toBe(404);
  });

  it("moves inline scripts into same-origin script files", async () => {
    process.env.CONTROL_SERVER_TEST = "1";
    const source = fs.readFileSync(path.join(__dirname, "..", "..", "control-build", "server.mjs"), "utf8");
    const { pathToFileURL } = await import("node:url");
    const mod = await import(/* @vite-ignore */ pathToFileURL(path.join(__dirname, "..", "..", "control-build", "server.mjs")).href);
    expect(source).toContain('import next from "next"');
    const html = '<html><head><script id="app-runtime-config">window.__APP_CONFIG__={"mode":"control"};</script><script src="/control/_next/static/a.js" async></script></head><body><script>self.__next_f.push([1,"x"])</script><script type="application/json">{"a":1}</script></body></html>';
    const out = mod.externalizeInlineScripts(html) as string;
    expect(out).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>[^<]/);
    expect(out).toContain('src="/control/_next/static/a.js"');
    expect(out.match(/src="\/control\/_csp\/[0-9a-f]{32}\.js"/g)?.length).toBe(2);
    const hash = /src="\/control\/_csp\/([0-9a-f]{32})\.js"/.exec(out)![1];
    expect(mod.storedScript(hash)).toBe('window.__APP_CONFIG__={"mode":"control"};');
    expect(mod.SECURITY_HEADERS["content-security-policy"]).toBe("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'");
    expect(mod.SECURITY_HEADERS["cross-origin-opener-policy"]).toBe("same-origin");
    expect(mod.SECURITY_HEADERS["referrer-policy"]).toBe("no-referrer");
  });
});

describe("control panel screens", () => {
  it("calls the control API under /control/api and links within the /control base path", () => {
    const dir = path.join(__dirname, "..", "components", "control");
    const api = fs.readFileSync(path.join(dir, "control-api.ts"), "utf8");
    expect(api).toContain('export const CONTROL_API_BASE = "/control/api"');
    expect(api).not.toMatch(/fetch\(`\/platform/);
    expect(api).toContain('{ href: "/", label: "Customers" }');
    expect(api).toContain('"/control/auth/step-up"');
    const ops = fs.readFileSync(path.join(dir, "operations.tsx"), "utf8");
    for (const label of ['label: "Status"', 'label: "Logs"', 'label: "Capacity"', "Live stream", "Workspace slug", "Stop session"]) expect(ops).toContain(label);
  });
});
