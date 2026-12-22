// Fails when ESLint reports more problems for a rule than docs/baselines/lint-baseline.json allows.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const baselinePath = path.join(root, "docs", "baselines", "lint-baseline.json");
const baseline = JSON.parse(fs.readFileSync(baselinePath, "utf8"));
const require = createRequire(path.join(root, "package.json"));
const eslintBin = path.join(path.dirname(require.resolve("eslint/package.json")), "bin", "eslint.js");

let output;
try {
  output = execFileSync(process.execPath, [eslintBin, "app", "--format", "json"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
} catch (error) {
  if (!error.stdout) throw error;
  output = error.stdout;
}

const results = JSON.parse(output);
const counts = {};
let total = 0;
for (const file of results) {
  for (const message of file.messages) {
    const rule = message.ruleId || "(fatal)";
    counts[rule] = (counts[rule] || 0) + 1;
    total += 1;
  }
}

const regressions = [];
for (const [rule, count] of Object.entries(counts)) {
  const allowed = baseline.rules[rule] ?? 0;
  if (count > allowed) regressions.push(`${rule}: ${count} > baseline ${allowed}`);
}

console.log(`lint problems: ${total} (baseline total ${baseline.total})`);
for (const rule of Object.keys({ ...baseline.rules, ...counts }).sort()) {
  console.log(`  ${rule}: ${counts[rule] ?? 0} / baseline ${baseline.rules[rule] ?? 0}`);
}

if (regressions.length) {
  console.error("Lint ratchet failed. These rules have more problems than the baseline:");
  for (const line of regressions) console.error(`  ${line}`);
  process.exit(1);
}
console.log("Lint ratchet passed.");
