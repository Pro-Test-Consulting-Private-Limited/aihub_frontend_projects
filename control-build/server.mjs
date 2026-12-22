/**
 * Production server for the control panel frontend.
 *
 * The Content-Security-Policy of /control allows scripts only from 'self' and no inline scripts.
 * Next.js writes inline scripts into its HTML, so this server moves the content of every inline
 * script into a same-origin script file under /control/_csp/<hash>.js and references it with src.
 * The order of the scripts stays the same.
 */
import http from "node:http";
import { createHash } from "node:crypto";
import next from "next";

const port = Number(process.env.PORT || 3000);
const hostname = process.env.HOSTNAME || "0.0.0.0";
const BASE = "/control";
const SCRIPT_PREFIX = `${BASE}/_csp/`;

export const SECURITY_HEADERS = {
  "content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  "cross-origin-opener-policy": "same-origin",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
};

const scripts = new Map();
const MAX_SCRIPTS = 5000;

export function externalizeInlineScripts(html) {
  return html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (match, attrs, body) => {
    if (/\bsrc\s*=/.test(attrs)) return match;
    const type = /\btype\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1]?.toLowerCase();
    if (type && !["text/javascript", "application/javascript", "module"].includes(type)) {
      // Data blocks such as application/json are not executed; remove them rather than leave inline content.
      return "";
    }
    if (!body.trim()) return match;
    const hash = createHash("sha256").update(body).digest("hex").slice(0, 32);
    if (!scripts.has(hash)) {
      if (scripts.size >= MAX_SCRIPTS) scripts.delete(scripts.keys().next().value);
      scripts.set(hash, body);
    }
    const cleanAttrs = attrs.replace(/\snonce\s*=\s*("[^"]*"|'[^']*')/gi, "");
    return `<script${cleanAttrs} src="${SCRIPT_PREFIX}${hash}.js"></script>`;
  });
}

export function storedScript(hash) {
  return scripts.get(hash);
}

if (process.env.CONTROL_SERVER_TEST !== "1") {
  const app = next({ dev: false, hostname, port });
  const handle = app.getRequestHandler();
  await app.prepare();

  const server = http.createServer((req, res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    const url = new URL(req.url || "/", "http://localhost");

    if (url.pathname.startsWith(SCRIPT_PREFIX) && url.pathname.endsWith(".js")) {
      const body = storedScript(url.pathname.slice(SCRIPT_PREFIX.length, -3));
      if (body === undefined) {
        res.writeHead(404, { "content-type": "text/plain" });
        return res.end("Not found");
      }
      res.writeHead(200, { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=31536000, immutable" });
      return res.end(body);
    }

    if (url.pathname === "/" || url.pathname === "") {
      res.writeHead(308, { location: `${BASE}${url.search}` });
      return res.end();
    }

    const chunks = [];
    const originalWrite = res.write.bind(res);
    const originalEnd = res.end.bind(res);
    let buffering = null;
    const isHtml = () => String(res.getHeader("content-type") || "").includes("text/html");

    res.write = (chunk, ...args) => {
      if (buffering === null) buffering = isHtml();
      if (!buffering) return originalWrite(chunk, ...args);
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof args[0] === "string" ? args[0] : "utf8"));
      const cb = args.find((a) => typeof a === "function");
      if (cb) cb();
      return true;
    };
    res.end = (chunk, ...args) => {
      if (buffering === null) buffering = isHtml();
      if (!buffering) return originalEnd(chunk, ...args);
      if (chunk && typeof chunk !== "function") chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof args[0] === "string" ? args[0] : "utf8"));
      const html = externalizeInlineScripts(Buffer.concat(chunks).toString("utf8"));
      const out = Buffer.from(html, "utf8");
      if (!res.headersSent) {
        res.removeHeader("content-length");
        res.setHeader("content-length", String(out.length));
      }
      return originalEnd(out);
    };
    handle(req, res).catch((err) => {
      console.error("control panel request failed:", err instanceof Error ? err.message : String(err));
      if (!res.headersSent) res.writeHead(500);
      originalEnd("Internal error");
    });
  });

  server.listen(port, hostname, () => {
    console.log(`control panel on http://${hostname}:${port}${BASE}`);
  });
}
