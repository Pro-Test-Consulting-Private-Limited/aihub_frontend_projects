import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearPlatformLogin,
  exchangeEntraToken,
  getPlatformToken,
  platformRequest,
  storePlatformLogin,
  storedPlatformToken,
  PlatformApiError,
} from "./platform-session";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

beforeEach(() => {
  const sessionStorage = memoryStorage();
  vi.stubGlobal("window", { sessionStorage, dispatchEvent: () => true });
});

describe("platform session", () => {
  it("stores the access token until shortly before it expires", () => {
    storePlatformLogin({ accessToken: "platform-token", expiresIn: 900 });
    expect(storedPlatformToken()).toBe("platform-token");
    storePlatformLogin({ accessToken: "expired", expiresIn: 0 });
    clearPlatformLogin();
    expect(storedPlatformToken()).toBeNull();
  });

  it("does not call refresh when no platform session was started", async () => {
    const fetchImpl = vi.fn();
    vi.stubGlobal("fetch", fetchImpl);
    expect(await getPlatformToken()).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("renews an expired token with the refresh cookie", async () => {
    storePlatformLogin({ accessToken: "old", expiresIn: 900 });
    window.sessionStorage.setItem("aihub.platform.expiresAt", String(Date.now() - 1));
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ accessToken: "new", expiresIn: 900 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchImpl);
    expect(await getPlatformToken()).toBe("new");
    expect(fetchImpl).toHaveBeenCalledWith("/platform/auth/refresh", expect.objectContaining({ method: "POST" }));
  });

  it("exchanges a Microsoft ID token for a platform token", async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(JSON.parse(String(init?.body))).toEqual({ idToken: "entra-id-token" });
      return new Response(JSON.stringify({ accessToken: "platform", expiresIn: 900 }), { status: 200 });
    });
    expect(await exchangeEntraToken("entra-id-token", fetchImpl as unknown as typeof fetch)).toBe("platform");
    expect(fetchImpl.mock.calls[0][0]).toBe("/platform/auth/entra/exchange");
    expect(storedPlatformToken()).toBe("platform");
  });

  it("sends the platform token and reports API errors", async () => {
    storePlatformLogin({ accessToken: "platform", expiresIn: 900 });
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ error: "Forbidden", code: "forbidden" }), { status: 403, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchImpl);
    await expect(platformRequest("/api/workspace/members")).rejects.toBeInstanceOf(PlatformApiError);
    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer platform");
  });
});
