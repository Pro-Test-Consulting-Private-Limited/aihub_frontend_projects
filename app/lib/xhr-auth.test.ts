import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.fn();
const getFreshIdToken = vi.fn();

vi.mock("axios", () => ({
  default: {
    create: () => {
      const fn = (...args: unknown[]) => api(...args);
      fn.interceptors = { response: { use: () => undefined } };
      return fn;
    },
  },
}));
vi.mock("@/app/lib/msal", () => ({
  msalInstance: {
    getActiveAccount: () => ({ username: "user@example.com" }),
    getAllAccounts: () => [{ username: "user@example.com" }],
  },
  loginRequest: {},
}));
vi.mock("@/app/lib/auth-client", () => ({
  getFreshIdToken: (...args: unknown[]) => getFreshIdToken(...args),
}));

import request from "@/xhr";

beforeEach(() => {
  api.mockReset();
  getFreshIdToken.mockReset();
  api.mockResolvedValue({ data: {} });
  getFreshIdToken.mockResolvedValue("id-token-value");
});

describe("xhr request authentication", () => {
  it("sends the ID token on a call that does not ask for it explicitly", async () => {
    await request({ method: "get", url: "http://backend.example/api/v1/projects" });
    expect(getFreshIdToken).toHaveBeenCalledTimes(1);
    expect(api.mock.calls[0][0].headers.Authorization).toBe("Bearer id-token-value");
  });

  it("sends the ID token when idToken is requested", async () => {
    await request({ method: "post", url: "http://backend.example/sessions/1/save", idToken: true });
    expect(api.mock.calls[0][0].headers.Authorization).toBe("Bearer id-token-value");
    expect(api.mock.calls[0][0]).not.toHaveProperty("idToken");
  });

  it("keeps skipAuth and sends no token", async () => {
    await request({ method: "get", url: "http://backend.example/health", skipAuth: true });
    expect(getFreshIdToken).not.toHaveBeenCalled();
    expect(api.mock.calls[0][0].headers.Authorization).toBeUndefined();
    expect(api.mock.calls[0][0]).not.toHaveProperty("skipAuth");
  });
});
