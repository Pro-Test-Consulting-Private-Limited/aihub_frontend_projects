"use client";

/**
 * Platform session in the browser.
 * The access token lives in sessionStorage and expires after 15 minutes.
 * It is renewed with the host-only refresh cookie through /platform/auth/refresh.
 */

export const PLATFORM_BASE = "/platform";
const TOKEN_KEY = "aihub.platform.accessToken";
const EXPIRY_KEY = "aihub.platform.expiresAt";

export type PlatformLogin = { accessToken: string; expiresIn: number; user?: unknown };

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function storePlatformLogin(login: PlatformLogin) {
  const s = storage();
  if (!s || !login.accessToken) return;
  s.setItem(TOKEN_KEY, login.accessToken);
  s.setItem(EXPIRY_KEY, String(Date.now() + Math.max(30, login.expiresIn - 30) * 1000));
  window.dispatchEvent(new Event("aihub-platform-session"));
}

export function clearPlatformLogin() {
  const s = storage();
  s?.removeItem(TOKEN_KEY);
  s?.removeItem(EXPIRY_KEY);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("aihub-platform-session"));
}

export function storedPlatformToken(): string | null {
  const s = storage();
  if (!s) return null;
  const token = s.getItem(TOKEN_KEY);
  const expires = Number(s.getItem(EXPIRY_KEY) || 0);
  if (!token || expires <= Date.now()) return null;
  return token;
}

export function hasPlatformSession(): boolean {
  return Boolean(storage()?.getItem(TOKEN_KEY));
}

let refreshing: Promise<string | null> | null = null;

export async function refreshPlatformToken(fetchImpl: typeof fetch = fetch): Promise<string | null> {
  if (!refreshing) {
    refreshing = fetchImpl(`${PLATFORM_BASE}/auth/refresh`, { method: "POST", credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) {
          clearPlatformLogin();
          return null;
        }
        const body = (await res.json()) as PlatformLogin;
        storePlatformLogin(body);
        return body.accessToken;
      })
      .catch(() => null)
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

/** Current platform access token, renewed through the refresh cookie when it has expired. */
export async function getPlatformToken(): Promise<string | null> {
  const token = storedPlatformToken();
  if (token) return token;
  if (!hasPlatformSession()) return null;
  return refreshPlatformToken();
}

/** Exchanges a Microsoft ID token for a platform session token. */
export async function exchangeEntraToken(idToken: string, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  const res = await fetchImpl(`${PLATFORM_BASE}/auth/entra/exchange`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  if (!res.ok) return null;
  const body = (await res.json()) as PlatformLogin;
  if (!body.accessToken) return null;
  storePlatformLogin(body);
  return body.accessToken;
}

export async function platformLogout(): Promise<void> {
  try {
    await fetch(`${PLATFORM_BASE}/auth/logout`, { method: "POST", credentials: "same-origin" });
  } catch {
    /* the local session is cleared regardless */
  }
  clearPlatformLogin();
}

export class PlatformApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Calls platform-api through the same-origin proxy with the platform token. */
export async function platformRequest<T = Record<string, unknown>>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean; token?: string | null } = {},
): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (options.body !== undefined) headers["content-type"] = "application/json";
  if (options.auth !== false) {
    const token = options.token ?? (await getPlatformToken());
    if (token) headers.authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${PLATFORM_BASE}${path}`, {
    method: options.method ?? (options.body !== undefined ? "POST" : "GET"),
    headers,
    credentials: "same-origin",
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const type = res.headers.get("content-type") || "";
  const data = type.includes("json") ? await res.json().catch(() => ({})) : await res.text();
  if (!res.ok) {
    const message = typeof data === "object" && data && "error" in data ? String((data as { error: unknown }).error) : `Request failed (${res.status})`;
    const code = typeof data === "object" && data && "code" in data ? String((data as { code: unknown }).code) : undefined;
    throw new PlatformApiError(res.status, message, code);
  }
  return data as T;
}
