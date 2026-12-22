import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { checkLogoFile } from "./branding";
import { permissionLicensed } from "./roles";
import { summarizeUsage } from "./usage";
import { reportsCsv } from "./reports";
import { HELP_ARTICLES, searchArticles } from "@/app/content/help/articles";
import { SETUP_STEPS } from "@/app/content/setup-steps";
import { SETTINGS_TABS } from "./settings-tabs";

describe("workspace pages", () => {
  it("has settings pages for every workspace section", () => {
    expect(SETTINGS_TABS.map((t) => t.label)).toEqual([
      "Members",
      "Roles",
      "Sign-in methods",
      "Branding",
      "Data sharing",
      "Models",
      "Usage",
      "Reports",
      "Cost",
      "Features",
      "Audit log",
    ]);
    expect(fs.existsSync(path.join(__dirname, "..", "..", "pages", "settings", "features", "page.tsx"))).toBe(true);
  });

  it("walks through the setup wizard steps in order", () => {
    expect(SETUP_STEPS.map((s) => s.key)).toEqual(["verify_email", "sign_in_methods", "who_can_join", "branding", "invite", "first_project", "data_sharing"]);
  });

  it("accepts png, jpg and svg logos up to 512 KB", () => {
    expect(checkLogoFile({ size: 1000, type: "image/png", name: "logo.png" })).toBeNull();
    expect(checkLogoFile({ size: 1000, type: "", name: "logo.svg" })).toBeNull();
    expect(checkLogoFile({ size: 600 * 1024, type: "image/png", name: "logo.png" })).toMatch(/512 KB/);
    expect(checkLogoFile({ size: 100, type: "image/gif", name: "logo.gif" })).toMatch(/PNG, JPG or SVG/);
  });

  it("disables permissions for features the workspace is not licensed for", () => {
    expect(permissionLicensed({ permission: "security.view", feature: "security", description: null }, ["sit"])).toBe(false);
    expect(permissionLicensed({ permission: "sit.view", feature: "sit", description: null }, ["sit"])).toBe(true);
    expect(permissionLicensed({ permission: "audit.view", feature: null, description: null }, ["sit"])).toBe(true);
  });

  it("separates hosted tokens from customer model tokens and cost", () => {
    const summary = summarizeUsage([
      { day: "2026-12-22", project_id: null, feature: "sit", kind: "model_call", quantity: 100, unit: "tokens", source: "hosted", input_tokens: 60, output_tokens: 40 },
      { day: "2026-12-22", project_id: null, feature: "sit", kind: "model_call", quantity: 50, unit: "tokens", source: "byo_key", input_tokens: 30, output_tokens: 20, estimated_cost: 0.25 },
      { day: "2026-12-22", project_id: null, feature: "recording", kind: "recording_minutes", quantity: 3.5, unit: "minutes", source: null, input_tokens: null, output_tokens: null },
    ]);
    expect(summary.hostedTokens).toBe(100);
    expect(summary.customerTokens).toBe(50);
    expect(summary.customerCost).toBeCloseTo(0.25);
    expect(summary.minutes).toBe(3.5);
  });

  it("exports reports as CSV", () => {
    expect(reportsCsv([{ feature: "sit", kind: "model_call", quantity: 10, unit: "tokens" }])).toBe("Feature,Kind,Quantity,Unit\nsit,model_call,10,tokens");
  });

  it("searches help articles", () => {
    expect(searchArticles(HELP_ARTICLES, "keyboard").map((a) => a.slug)).toContain("keyboard-shortcuts");
    expect(searchArticles(HELP_ARTICLES, "")).toHaveLength(HELP_ARTICLES.length);
    expect(searchArticles(HELP_ARTICLES, "zzzz-no-match")).toHaveLength(0);
  });
});
