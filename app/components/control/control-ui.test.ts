import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CONTROL_TABS, installTypeLabel, statusBadge } from "./control-api";
import { runtimeConfigFromEnv } from "@/app/lib/runtime-config";

const here = __dirname;
const read = (file: string) => fs.readFileSync(path.join(here, file), "utf8");

describe("control panel UI", () => {
  it("has the control panel screens", () => {
    expect(CONTROL_TABS.map((t) => t.label)).toEqual([
      "Customers",
      "Releases and rollouts",
      "Trials",
      "Operations",
      "Demo workspace",
      "Audit log",
      "Staff",
    ]);
    for (const route of ["", "releases", "trials", "operations", "demo", "audit", "staff"]) {
      expect(fs.existsSync(path.join(here, "..", "..", "control", route, "page.tsx"))).toBe(true);
    }
  });

  it("leaves out the old admin canvas, user, activity and history views", () => {
    const sources = fs.readdirSync(here).filter((f) => f.endsWith(".tsx")).map(read).join("\n");
    expect(sources).not.toMatch(/Saved canvases|Session history|AppAtlas activity|Who used what/);
  });

  it("shows usage only when shared", () => {
    expect(read("customers.tsx")).toContain("Not shared");
    expect(read("customers.tsx")).toContain("Licenses expiring in 30 / 60 / 90 days");
  });

  it("requires multi-factor authentication at staff sign-in", () => {
    const shell = read("control-shell.tsx");
    expect(shell).toContain("/control/auth/mfa/setup");
    expect(shell).toContain("/control/auth/mfa");
  });

  it("labels statuses and install types", () => {
    expect(statusBadge("active")).toContain("status");
    expect(statusBadge("suspended")).toContain("fail");
    expect(installTypeLabel("on_prem")).toBe("On-prem");
  });

  it("reads the application mode from the runtime environment", () => {
    expect(runtimeConfigFromEnv({ APP_MODE: "control" }).mode).toBe("control");
    expect(runtimeConfigFromEnv({}).mode).toBe("workspace");
  });
});
