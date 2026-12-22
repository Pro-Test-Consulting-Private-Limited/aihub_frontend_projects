// Secret scan used by scripts/precommit-scan.sh.
// Prints file names, line numbers and pattern names only, never matched values.
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const mode = process.argv[2] || "--staged";
const historyRange = process.argv[3] || "HEAD";
let failed = false;
const allowlistPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "secret-scan-allowlist.json");
const allowlist = fs.existsSync(allowlistPath)
  ? new Set(JSON.parse(fs.readFileSync(allowlistPath, "utf8")).entries.map((entry) => `${entry.file}|${entry.pattern}|${entry.lineHash}`))
  : new Set();
const writeAllowlist = mode === "--write-allowlist";
const discovered = [];

function lineHash(line) {
  return crypto.createHash("sha256").update(line.trim()).digest("hex").slice(0, 16);
}

function allowed(file, pattern, line) {
  const hash = lineHash(line);
  discovered.push({ file, pattern, lineHash: hash });
  return allowlist.has(`${file}|${pattern}|${hash}`);
}

function git(args, options = {}) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: options.encoding === undefined ? "utf8" : options.encoding,
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function isSecretName(file) {
  const name = path.posix.basename(file.replace(/\\/g, "/"));
  if (name === ".env" || name.startsWith(".env.")) {
    if (name.endsWith(".example") || name === "env.example") return false;
    return true;
  }
  if (/\.(pem|key|p12|pfx|age)$/i.test(name)) return true;
  if (/^id_(rsa|ed25519)(\..*)?$/.test(name)) return true;
  if (/htpasswd/i.test(name)) return true;
  return false;
}

function isPublicEnvFile(file, content) {
  if (path.posix.basename(file) !== ".env.production") return false;
  const keys = [];
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (match) keys.push(match[1]);
  }
  return keys.length > 0 && keys.every((key) => key.startsWith("NEXT_PUBLIC_"));
}

const patterns = [
  {
    name: "postgres URL with a password",
    test: (line) => {
      const match = line.match(/postgres(?:ql)?:\/\/[^:/\s]+:([^@\s]+)@/i);
      if (!match) return false;
      const password = match[1];
      return !/^(\$\{|\$[A-Za-z_]|<|__|change-?me$|password$|example$|\*+$)/i.test(password);
    },
  },
  { name: "Bearer token", test: (line) => /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/.test(line) },
  { name: "64-character hex string", test: (line) => /(^|[^A-Fa-f0-9])[A-Fa-f0-9]{64}([^A-Fa-f0-9]|$)/.test(line) },
  {
    name: "private key block",
    test: (line) => /BEGIN (RSA |OPENSSH |EC |DSA |ENCRYPTED )?PRIVATE KEY/.test(line),
  },
  { name: "Hugging Face token", test: (line) => /\bhf_[A-Za-z0-9]{20,}/.test(line) },
  { name: "sk- API key", test: (line) => /(^|[^A-Za-z0-9])sk-[A-Za-z0-9_-]{16,}/.test(line) },
];

function scan(label, file, buffer) {
  if (buffer.includes(0)) return;
  const content = buffer.toString("utf8");
  if (isSecretName(file) && !isPublicEnvFile(file, content) && !allowed(file, "secret-like filename", file)) {
    console.error(`precommit-scan: secret-like filename: ${label}`);
    failed = true;
  }
  const lines = content.split(/\r?\n/);
  lines.forEach((line, index) => {
    for (const pattern of patterns) {
      if (pattern.test(line) && !allowed(file, pattern.name, line)) {
        console.error(`precommit-scan: ${label}:${index + 1} matches ${pattern.name}`);
        failed = true;
      }
    }
  });
}

function list(args) {
  return git([...args, "-z"]).split("\0").filter(Boolean);
}

if (writeAllowlist) {
  const files = list(["ls-files"]);
  for (const file of files) {
    const full = path.join(root, file);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
    scan(file, file, fs.readFileSync(full));
  }
  const unique = [];
  const keys = new Set();
  for (const entry of discovered) {
    const key = `${entry.file}|${entry.pattern}|${entry.lineHash}`;
    if (keys.has(key)) continue;
    keys.add(key);
    unique.push(entry);
  }
  fs.writeFileSync(
    allowlistPath,
    JSON.stringify(
      {
        note: "Matches already present in tracked files when the scan was introduced. The hash identifies the line without storing its content. New matches fail the scan.",
        entries: unique,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`precommit-scan: wrote ${unique.length} allowlist entries`);
  process.exit(0);
}

if (mode === "--history") {
  const commits = git(["rev-list", historyRange]).split(/\r?\n/).filter(Boolean);
  const seen = new Set();
  for (const commit of commits) {
    const entries = git(["ls-tree", "-r", "-z", commit]).split("\0").filter(Boolean);
    for (const entry of entries) {
      const tab = entry.indexOf("\t");
      const meta = entry.slice(0, tab).split(" ");
      const file = entry.slice(tab + 1);
      const blob = meta[2];
      const key = `${blob}:${file}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (meta[1] !== "blob") continue;
      const buffer = git(["cat-file", "blob", blob], { encoding: "buffer" });
      scan(`${commit.slice(0, 12)}:${file}`, file, buffer);
    }
  }
} else {
  const files =
    mode === "--all"
      ? list(["ls-files"])
      : list(["diff", "--cached", "--name-only", "--diff-filter=ACMR"]);
  for (const file of files) {
    let buffer;
    if (mode === "--all") {
      const full = path.join(root, file);
      if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
      buffer = fs.readFileSync(full);
    } else {
      try {
        buffer = git(["show", `:${file}`], { encoding: "buffer" });
      } catch {
        continue;
      }
    }
    scan(file, file, buffer);
  }
}

if (failed) {
  console.error("precommit-scan: failed");
  process.exit(1);
}
console.log("precommit-scan: ok");
