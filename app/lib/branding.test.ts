import { describe, expect, it, vi } from "vitest";
import { brandingAssetUrl, brandingStyle, DEFAULT_BRANDING, loadBranding, resetBrandingCache } from "./branding";

describe("workspace branding", () => {
  it("serves branding assets through the same-origin proxy", () => {
    expect(brandingAssetUrl("/branding/assets/logo_light?v=1")).toBe("/platform/branding/assets/logo_light?v=1");
    expect(brandingAssetUrl("https://cdn.example.com/logo.png")).toBe("https://cdn.example.com/logo.png");
    expect(brandingAssetUrl("javascript:alert(1)")).toBeNull();
    expect(brandingAssetUrl(null)).toBeNull();
  });

  it("overrides only the primary and accent variables", () => {
    expect(brandingStyle({ primaryColor: "#123456", accentColor: "#abcdef" })).toBe(
      ":root,.aihub-root{--purple:#123456;--primary:#123456;--purple2:#abcdef;--accent:#abcdef}",
    );
    expect(brandingStyle({ primaryColor: "red; background:url(x)", accentColor: null })).toBe("");
  });

  it("loads branding for the host and falls back to defaults", async () => {
    resetBrandingCache();
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ productName: "Acme Corp Hub", poweredBy: false }), { status: 200 }));
    const branding = await loadBranding(fetchImpl as unknown as typeof fetch);
    expect(fetchImpl).toHaveBeenCalledWith("/platform/branding", expect.anything());
    expect(branding.productName).toBe("Acme Corp Hub");
    expect(branding.poweredBy).toBe(false);
    resetBrandingCache();
    const failing = vi.fn(async () => new Response("", { status: 404 }));
    expect((await loadBranding(failing as unknown as typeof fetch)).productName).toBe(DEFAULT_BRANDING.productName);
  });
});
