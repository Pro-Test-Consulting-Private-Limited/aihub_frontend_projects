import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { isReservedControlPath } from "../../middleware";

describe("workspace frontend reserves the control panel paths", () => {
  it("reserves /control and /control-api and their subpaths", () => {
    for (const p of ["/control", "/control/", "/control/operations", "/control-api", "/control-api/api/control/customers", "/Control/Staff"]) {
      expect(isReservedControlPath(p), p).toBe(true);
    }
  });

  it("leaves workspace routes alone", () => {
    for (const p of ["/", "/projects", "/controls", "/control-panel", "/platform/api/workspace", "/settings"]) {
      expect(isReservedControlPath(p), p).toBe(false);
    }
  });

  it("builds the control panel under basePath /control with the control security headers", () => {
    const config = fs.readFileSync(path.join(__dirname, "..", "..", "next.config.js"), "utf8");
    expect(config).toContain('basePath: "/control"');
    expect(config).toContain("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'");
    expect(config).toContain("Cross-Origin-Opener-Policy");
    expect(config).toContain("Referrer-Policy");
    const dockerfile = fs.readFileSync(path.join(__dirname, "..", "..", "Dockerfile"), "utf8");
    expect(dockerfile).toContain("CONTROL_BUILD");
    expect(dockerfile).toContain("prepare-control-build.mjs");
  });
});
