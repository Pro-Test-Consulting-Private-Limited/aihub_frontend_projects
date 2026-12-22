/**
 * Prepares the source tree for the control panel image (CONTROL_BUILD=1).
 *
 * The control panel is served under basePath /control, so its pages move from app/control/* to the
 * root of app/. Workspace pages and workspace API route handlers are removed from the control image;
 * shared components, libraries and styles stay.
 * Run only inside the image build: it changes files in place.
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const app = path.join(root, "app");

if (process.env.CONTROL_BUILD !== "1") {
  console.error("prepare-control-build runs only with CONTROL_BUILD=1, inside the control panel image build");
  process.exit(1);
}

const ROUTE_FILE = /^(page|route|default|template|loading|error|not-found|global-error)\.(tsx?|jsx?)$/;

function removeRoutes(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) removeRoutes(full);
    else if (ROUTE_FILE.test(entry.name) || /\.test\.(tsx?|jsx?)$/.test(entry.name)) fs.rmSync(full);
  }
}

for (const entry of fs.readdirSync(app, { withFileTypes: true })) {
  const full = path.join(app, entry.name);
  if (entry.name === "control") continue;
  if (entry.isDirectory()) removeRoutes(full);
  else if (ROUTE_FILE.test(entry.name)) fs.rmSync(full);
}

const control = path.join(app, "control");
for (const entry of fs.readdirSync(control)) {
  fs.cpSync(path.join(control, entry), path.join(app, entry), { recursive: true, force: true });
}
fs.rmSync(control, { recursive: true, force: true });

const routes = path.join(root, "control-build", "routes");
for (const entry of fs.readdirSync(routes)) {
  fs.cpSync(path.join(routes, entry), path.join(app, entry), { recursive: true });
}

// The workspace middleware reserves /control; the control panel does not use it.
fs.rmSync(path.join(root, "middleware.ts"), { force: true });

console.log("control panel build prepared: pages served from /control");
