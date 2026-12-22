/**
 * Adds the workspace host headers to server-side calls to the internal AppAtlas API,
 * so the backend selects the workspace of the browser request.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const secret = process.env.INTERNAL_SERVICE_SECRET || "";
  if (!secret) return;
  const bases = [
    process.env.APPATLAS_API_INTERNAL,
    process.env.APPATLAS_API,
    "http://127.0.0.1:4400",
  ]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.replace(/\/atlas-api\/?$/, "").replace(/\/$/, ""));

  const original = globalThis.fetch;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (!bases.some((base) => url === base || url.startsWith(`${base}/`))) return original(input, init);
    let host = "";
    try {
      const { headers } = await import("next/headers");
      host = (await headers()).get("host") ?? "";
    } catch {
      host = "";
    }
    if (!host) return original(input, init);
    const nextHeaders = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    nextHeaders.set("X-Workspace-Host", host);
    nextHeaders.set("X-Internal-Auth", secret);
    return original(input, { ...init, headers: nextHeaders });
  };
}
