import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountInfo, IPublicClientApplication } from "@azure/msal-browser";

vi.mock("@/app/lib/msal", () => ({
  loginRequest: { scopes: ["openid"] },
  graphTeamsRequest: { scopes: [] },
}));

import { getFreshIdToken } from "./auth-client";
import { clearPlatformLogin, storePlatformLogin } from "./platform-session";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const account = { username: "owner@acme.example" } as AccountInfo;
const idToken = `h.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.s`;

function msal() {
  const acquireTokenSilent = vi.fn(async () => ({ idToken }));
  return { instance: { acquireTokenSilent } as unknown as IPublicClientApplication, acquireTokenSilent };
}

beforeEach(() => {
  vi.stubGlobal("window", { sessionStorage: memoryStorage(), dispatchEvent: () => true });
  clearPlatformLogin();
});

describe("token for API calls", () => {
  it("uses the platform session token for users signed in with an email code", async () => {
    storePlatformLogin({ accessToken: "platform-token", expiresIn: 900 });
    const { instance, acquireTokenSilent } = msal();
    expect(await getFreshIdToken(instance, [])).toBe("platform-token");
    expect(acquireTokenSilent).not.toHaveBeenCalled();
  });

  it("exchanges a Microsoft ID token for a platform token", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ accessToken: "exchanged-token", expiresIn: 900 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchImpl);
    const { instance } = msal();
    expect(await getFreshIdToken(instance, [account])).toBe("exchanged-token");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("returns the Microsoft ID token when the exchange is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    const { instance } = msal();
    expect(await getFreshIdToken(instance, [account])).toBe(idToken);
  });
});
