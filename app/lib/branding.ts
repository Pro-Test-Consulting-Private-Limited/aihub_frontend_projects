"use client";

import { useEffect, useState } from "react";

export type Branding = {
  productName: string;
  logoLightUrl: string | null;
  logoDarkUrl: string | null;
  faviconUrl: string | null;
  primaryColor: string | null;
  accentColor: string | null;
  loginText: string | null;
  supportLink: string | null;
  poweredBy: boolean;
  css?: string;
};

export const DEFAULT_BRANDING: Branding = {
  productName: "AI Accelerators",
  logoLightUrl: null,
  logoDarkUrl: null,
  faviconUrl: null,
  primaryColor: null,
  accentColor: null,
  loginText: null,
  supportLink: null,
  poweredBy: true,
};

/** Logo and asset URLs from platform-api are served through the same-origin proxy. */
export function brandingAssetUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("/branding/")) return `/platform${url}`;
  if (/^https?:\/\//i.test(url)) return url;
  return null;
}

/** CSS that overrides only the primary and accent colors of the existing design. */
export function brandingStyle(branding: Pick<Branding, "primaryColor" | "accentColor">): string {
  const rules: string[] = [];
  if (branding.primaryColor && /^#[0-9a-f]{6}$/i.test(branding.primaryColor)) {
    rules.push(`--purple:${branding.primaryColor}`, `--primary:${branding.primaryColor}`);
  }
  if (branding.accentColor && /^#[0-9a-f]{6}$/i.test(branding.accentColor)) {
    rules.push(`--purple2:${branding.accentColor}`, `--accent:${branding.accentColor}`);
  }
  return rules.length ? `:root,.aihub-root{${rules.join(";")}}` : "";
}

let cached: Promise<Branding> | null = null;

export function loadBranding(fetchImpl: typeof fetch = fetch): Promise<Branding> {
  if (!cached) {
    const brandingPath = process.env.NEXT_PUBLIC_CONTROL_BUILD === "1" ? "/control/platform/branding" : "/platform/branding";
    cached = fetchImpl(brandingPath, { headers: { accept: "application/json" } })
      .then(async (res) => (res.ok ? { ...DEFAULT_BRANDING, ...((await res.json()) as Partial<Branding>) } : DEFAULT_BRANDING))
      .catch(() => DEFAULT_BRANDING);
  }
  return cached;
}

export function resetBrandingCache() {
  cached = null;
}

export function useBranding(): Branding {
  const [branding, setBranding] = useState<Branding>(DEFAULT_BRANDING);
  useEffect(() => {
    let active = true;
    void loadBranding().then((b) => {
      if (active) setBranding(b);
    });
    return () => {
      active = false;
    };
  }, []);
  return branding;
}

/** Applies the workspace branding to the document: title, favicon and color variables. */
export function applyBranding(branding: Branding, doc: Document = document) {
  if (branding.productName) doc.title = branding.productName;
  const favicon = brandingAssetUrl(branding.faviconUrl);
  if (favicon) {
    let link = doc.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (!link) {
      link = doc.createElement("link");
      link.rel = "icon";
      doc.head.appendChild(link);
    }
    link.href = favicon;
  }
  let style = doc.getElementById("workspace-branding");
  if (!style) {
    style = doc.createElement("style");
    style.id = "workspace-branding";
    doc.head.appendChild(style);
  }
  style.textContent = brandingStyle(branding);
}
