import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (name: string) => fs.readFileSync(path.join(__dirname, name), "utf8");

describe("migration connection", () => {
  it("uses MIGRATION_DATABASE_URL for schema statements when it is set", () => {
    const source = read("db.ts");
    expect(source).toMatch(/process\.env\.MIGRATION_DATABASE_URL && process\.env\.MIGRATION_DATABASE_URL !== process\.env\.DATABASE_URL/);
    expect(source).toMatch(/await migrationPool\.query\("select platform\.apply_workspace_scoping\(\)"\)/);
  });

  it("creates the integrations table through the migration connection", () => {
    const source = read("integrations-db.ts");
    expect(source).toMatch(/import \{ applyWorkspaceScoping, migrationPool, pool \} from "@\/app\/lib\/db";/);
    expect(source).toMatch(/await migrationPool\.query\(`/);
  });
});
