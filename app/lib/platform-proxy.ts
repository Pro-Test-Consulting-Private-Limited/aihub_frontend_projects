/**
 * Same-origin proxy to platform-api.
 * Browser calls /platform/<path>; the request is forwarded with the workspace host of this site,
 * so platform-api resolves the same workspace and the refresh cookie stays on this host.
 */

export const PLATFORM_PREFIX = "/platform";

export function platformApiBase(env: Record<string, string | undefined> = process.env): string {
  return (env.PLATFORM_API_URL || "http://platform-api:4700").replace(/\/+$/, "");
}

/** Only platform paths that the browser needs are forwarded. */
export function isAllowedPlatformPath(path: string): boolean {
  if (path.includes("..") || path.includes("//")) return false;
  return (
    path === "/.well-known/jwks.json" ||
    path === "/config.json" ||
    path === "/branding" ||
    path.startsWith("/branding/assets/") ||
    path === "/auth" ||
    path.startsWith("/auth/") ||
    path === "/api/workspace" ||
    path.startsWith("/api/workspace/")
  );
}

/** Moves the refresh cookie to the proxy path so the browser sends it to /platform/auth. */
export function rewriteSetCookie(cookie: string, secure = true): string {
  let out = cookie.replace(/;\s*Path=\/auth(?=;|$)/i, `; Path=${PLATFORM_PREFIX}/auth`);
  if (!secure) out = out.replace(/;\s*Secure(?=;|$)/i, "");
  return out;
}

export function upstreamHeaders(req: Request): Headers {
  const headers = new Headers();
  // The staff session cookie is for the control panel only and is not forwarded to workspace services.
  for (const name of ["authorization", "content-type", "accept", "user-agent"]) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }
  const cookie = (req.headers.get("cookie") || "")
    .split(";")
    .map((c) => c.trim())
    .filter((c) => c && !/^(__Secure-)?control_session=/.test(c))
    .join("; ");
  if (cookie) headers.set("cookie", cookie);
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (host) headers.set("x-forwarded-host", host.split(",")[0].trim());
  const ip = req.headers.get("x-forwarded-for");
  if (ip) headers.set("x-forwarded-for", ip);
  return headers;
}

export async function proxyToPlatform(
  req: Request,
  path: string,
  options: { fetchImpl?: typeof fetch; env?: Record<string, string | undefined> } = {},
): Promise<Response> {
  if (!isAllowedPlatformPath(path)) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const env = options.env ?? process.env;
  const search = new URL(req.url).search;
  const target = `${platformApiBase(env)}${path}${search}`;
  const init: RequestInit = {
    method: req.method,
    headers: upstreamHeaders(req),
    redirect: "manual",
    cache: "no-store",
  };
  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = Buffer.from(await req.arrayBuffer());
  }
  let res: Response;
  try {
    res = await (options.fetchImpl ?? fetch)(target, init);
  } catch {
    return Response.json({ error: "Platform service is unavailable" }, { status: 502 });
  }
  const out = new Headers();
  for (const name of ["content-type", "cache-control", "location", "content-security-policy", "x-content-type-options"]) {
    const value = res.headers.get(name);
    if (value) out.set(name, value);
  }
  const secure = (req.headers.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "")) === "https";
  const cookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  for (const cookie of cookies) out.append("set-cookie", rewriteSetCookie(cookie, secure));
  const location = out.get("location");
  if (location && location.startsWith("/auth")) out.set("location", `${PLATFORM_PREFIX}${location}`);
  return new Response(res.status === 204 || res.status === 304 ? null : res.body, { status: res.status, headers: out });
}
