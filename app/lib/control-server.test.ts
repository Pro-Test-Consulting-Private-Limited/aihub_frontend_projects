import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runtimeConfigFromEnv } from "./runtime-config";

const root = path.join(__dirname, "..", "..");

async function server() {
  process.env.CONTROL_SERVER_TEST = "1";
  return (await import(pathToFileURL(path.join(root, "control-build", "server.mjs")).href)) as {
    externalizeInlineScripts: (html: string) => string;
    storedScript: (hash: string) => string | undefined;
    SECURITY_HEADERS: Record<string, string>;
  };
}

describe("control panel server", () => {
  it("moves inline scripts into same-origin files so script-src 'self' allows them", async () => {
    const { externalizeInlineScripts, storedScript } = await server();
    const html = '<html><head><script>window.__APP_CONFIG__={"mode":"control"};</script><script src="/control/_next/static/a.js"></script></head><body><script id="x" nonce="abc">self.__next_f.push([1,"data"])</script><script type="application/json">{"a":1}</script></body></html>';
    const out = externalizeInlineScripts(html);
    const inline = [...out.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter((m) => !/\bsrc\s*=/.test(m[1]) && m[2].trim());
    expect(inline).toHaveLength(0);
    expect(out).toContain('src="/control/_next/static/a.js"');
    expect(out).not.toContain("nonce=");
    expect(out).not.toContain('type="application/json"');
    const hashes = [...out.matchAll(/src="\/control\/_csp\/([0-9a-f]+)\.js"/g)].map((m) => m[1]);
    expect(hashes).toHaveLength(2);
    expect(storedScript(hashes[0])).toBe('window.__APP_CONFIG__={"mode":"control"};');
    expect(storedScript(hashes[1])).toBe('self.__next_f.push([1,"data"])');
  });

  it("sends the control security headers", async () => {
    const { SECURITY_HEADERS } = await server();
    expect(SECURITY_HEADERS["content-security-policy"]).toBe("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'");
    expect(SECURITY_HEADERS["content-security-policy"]).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(SECURITY_HEADERS["cross-origin-opener-policy"]).toBe("same-origin");
    expect(SECURITY_HEADERS["x-content-type-options"]).toBe("nosniff");
    expect(SECURITY_HEADERS["referrer-policy"]).toBe("no-referrer");
  });

  it("publishes the configured product domain to the control panel", () => {
    expect(runtimeConfigFromEnv({ PRODUCT_DOMAIN: "aihub.example.com" }).productDomain).toBe("aihub.example.com");
    expect(runtimeConfigFromEnv({}).productDomain).toBe("");
    const page = fs.readFileSync(path.join(root, "app", "control", "page.tsx"), "utf8");
    expect(page).toContain('productDomain={runtimeValue("productDomain") || ""}');
  });
});
