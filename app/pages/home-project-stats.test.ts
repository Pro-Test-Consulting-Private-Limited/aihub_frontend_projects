import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HOME_PROJECT_STATS } from "../constants/options";

describe("home project statistics", () => {
  it("has no fixed counts", () => {
    for (const item of HOME_PROJECT_STATS) {
      expect(item).not.toHaveProperty("count");
    }
    expect(HOME_PROJECT_STATS.map((item) => item.value)).toEqual(["active-projects", "completed-projects", "pending-projects"]);
  });

  it("counts the projects of the workspace by status", () => {
    const source = fs.readFileSync(path.join(__dirname, "page.tsx"), "utf8");
    expect(source).toContain("{projectStatCount(item.value)}");
    expect(source).toMatch(/projects\.filter\(\(project\) => String\(project\.status \?\? ""\)\.toLowerCase\(\) === status\)\.length/);
  });
});
