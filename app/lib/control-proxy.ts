/**
 * Proxy from the control panel frontend (/control/api/...) to platform-api running in control mode.
 * Only control paths are forwarded. The browser Origin and the control request header are passed on,
 * because platform-api checks both on state-changing requests.
 */

export const CONTROL_SECURITY_HEADERS: Record<string, string> = {
  "content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  "cross-origin-opener-policy": "same-origin",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
};

export function controlApiBase(env: Record<string, string | undefined> = process.env): string {
  return (env.PLATFORM_API_URL || "http://platform-control:4700").replace(/\/+$/, "");
}

export function controlUpstreamPath(path: string): string | null {
  const clean = path.replace(/^\/+/, "");
  if (clean.includes("..") || clean.includes("//") || /[^\w./-]/.test(clean)) return null;
  if (clean === "branding" || clean === "health") return `/${clean}`;
  if (clean === "control/auth" || clean.startsWith("control/auth/")) return `/${clean}`;
  if (clean === "api/control" || clean.startsWith("api/control/")) return `/${clean}`;
  return null;
}

export function controlUpstreamHeaders(req: Request): Headers {
  const headers = new Headers();
  for (const name of ["content-type", "accept", "cookie", "user-agent", "x-control-request", "origin", "last-event-id"]) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }
  // Workspace bearer tokens are never forwarded to the control API.
  const ip = req.headers.get("x-forwarded-for");
  if (ip) headers.set("x-forwarded-for", ip);
  return headers;
}

export async function proxyControl(
  req: Request,
  path: string,
  options: { fetchImpl?: typeof fetch; env?: Record<string, string | undefined> } = {},
): Promise<Response> {
  const upstream = controlUpstreamPath(path);
  if (!upstream) return Response.json({ error: "Not found" }, { status: 404, headers: CONTROL_SECURITY_HEADERS });
  const env = options.env ?? process.env;
  const init: RequestInit = {
    method: req.method,
    headers: controlUpstreamHeaders(req),
    redirect: "manual",
    cache: "no-store",
  };
  if (req.method !== "GET" && req.method !== "HEAD") init.body = Buffer.from(await req.arrayBuffer());
  let res: Response;
  try {
    res = await (options.fetchImpl ?? fetch)(`${controlApiBase(env)}${upstream}${new URL(req.url).search}`, init);
  } catch {
    return Response.json({ error: "Control service is unavailable" }, { status: 502, headers: CONTROL_SECURITY_HEADERS });
  }
  const out = new Headers(CONTROL_SECURITY_HEADERS);
  for (const name of ["content-type", "cache-control", "x-accel-buffering"]) {
    const value = res.headers.get(name);
    if (value) out.set(name, value);
  }
  const cookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  for (const cookie of cookies) out.append("set-cookie", cookie);
  return new Response(req.method === "HEAD" || res.status === 204 || res.status === 304 ? null : res.body, { status: res.status, headers: out });
}
