import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const source = fs.readFileSync(path.join(__dirname, "projectsStore.tsx"), "utf8");

describe("project requests", () => {
  it("sends the session token when loading projects", () => {
    expect(source).toMatch(/fetch\("\/api\/projects", \{ headers: token \? \{ Authorization: `Bearer \$\{token\}` \} : \{\} \}\)/);
    expect(source).not.toMatch(/fetch\("\/api\/projects"\)/);
  });

  it("gets the token for every project request from the shared API token helper", () => {
    expect(source).toMatch(/return getFreshIdToken\(instance, accounts\);/);
  });
});
