"use client";

import { useEffect, useState } from "react";
import { platformRequest } from "@/app/lib/platform-session";
import { brandingAssetUrl, resetBrandingCache } from "@/app/lib/branding";
import { LoadState, runAction, usePlatformData } from "./data";

type BrandingRow = {
  product_name?: string | null;
  logo_light_url?: string | null;
  logo_dark_url?: string | null;
  favicon_url?: string | null;
  primary_color?: string | null;
  accent_color?: string | null;
  login_text?: string | null;
  support_link?: string | null;
  powered_by?: boolean | null;
};

export const LOGO_MAX_BYTES = 512 * 1024;
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/svg+xml"];

export function checkLogoFile(file: { size: number; type: string; name: string }): string | null {
  if (file.size > LOGO_MAX_BYTES) return "Logo must be 512 KB or smaller";
  const name = file.name.toLowerCase();
  if (!LOGO_TYPES.includes(file.type) && !/\.(png|jpe?g|svg)$/.test(name)) return "Logo must be a PNG, JPG or SVG file";
  return null;
}

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function announceUpdate() {
  resetBrandingCache();
  window.dispatchEvent(new Event("aihub-branding-updated"));
}

export default function BrandingSettings({ compact = false }: { compact?: boolean }) {
  const branding = usePlatformData<BrandingRow>("/api/workspace/branding");
  const [form, setForm] = useState({
    productName: "",
    primaryColor: "#8664F2",
    accentColor: "#A05DFF",
    loginText: "",
    supportLink: "",
    poweredBy: true,
  });

  useEffect(() => {
    const b = branding.data;
    if (!b) return;
    const timer = setTimeout(
      () =>
        setForm({
          productName: b.product_name ?? "AI Accelerators",
          primaryColor: b.primary_color ?? "#8664F2",
          accentColor: b.accent_color ?? "#A05DFF",
          loginText: b.login_text ?? "",
          supportLink: b.support_link ?? "",
          poweredBy: b.powered_by ?? true,
        }),
      0,
    );
    return () => clearTimeout(timer);
  }, [branding.data]);

  const save = () =>
    runAction(async () => {
      await platformRequest("/api/workspace/branding", { method: "PUT", body: form });
      await branding.reload();
      announceUpdate();
    }, "Branding saved");

  const upload = (name: "logo_light" | "logo_dark" | "favicon", file: File | undefined) => {
    if (!file) return;
    const problem = checkLogoFile(file);
    if (problem) {
      void runAction(async () => {
        throw new Error(problem);
      });
      return;
    }
    void runAction(async () => {
      await platformRequest(`/api/workspace/branding/${name}`, { method: "PUT", body: { data: await readBase64(file) } });
      await branding.reload();
      announceUpdate();
    }, "Logo uploaded");
  };

  const logos: { name: "logo_light" | "logo_dark" | "favicon"; label: string; url?: string | null }[] = [
    { name: "logo_light", label: "Logo for the light theme", url: branding.data?.logo_light_url },
    { name: "logo_dark", label: "Logo for the dark theme", url: branding.data?.logo_dark_url },
    { name: "favicon", label: "Favicon", url: branding.data?.favicon_url },
  ];

  return (
    <div className="aihub-card">
      <h3>{compact ? "Check your branding" : "Branding"}</h3>
      <div className="hint">Branding appears on the login and invitation pages, emails, page titles, posters, share links and exports.</div>
      <LoadState loading={branding.loading && !branding.data} error={branding.error} />
      <div className="aihub-grid">
        <div className="aihub-field">
          <label htmlFor="brand-name">Product name</label>
          <input id="brand-name" type="text" value={form.productName} onChange={(e) => setForm({ ...form, productName: e.target.value })} />
        </div>
        <div className="aihub-field">
          <label htmlFor="brand-login">Login page text</label>
          <input id="brand-login" type="text" value={form.loginText} onChange={(e) => setForm({ ...form, loginText: e.target.value })} />
        </div>
        <div className="aihub-field">
          <label htmlFor="brand-primary">Primary color</label>
          <div className="aihub-actions">
            <input id="brand-primary" type="color" value={form.primaryColor} onChange={(e) => setForm({ ...form, primaryColor: e.target.value })} />
            <input type="text" aria-label="Primary color value" style={{ width: 120 }} value={form.primaryColor} onChange={(e) => setForm({ ...form, primaryColor: e.target.value })} />
          </div>
        </div>
        <div className="aihub-field">
          <label htmlFor="brand-accent">Accent color</label>
          <div className="aihub-actions">
            <input id="brand-accent" type="color" value={form.accentColor} onChange={(e) => setForm({ ...form, accentColor: e.target.value })} />
            <input type="text" aria-label="Accent color value" style={{ width: 120 }} value={form.accentColor} onChange={(e) => setForm({ ...form, accentColor: e.target.value })} />
          </div>
        </div>
        <div className="aihub-field">
          <label htmlFor="brand-support">Support link</label>
          <input id="brand-support" type="text" value={form.supportLink} onChange={(e) => setForm({ ...form, supportLink: e.target.value })} placeholder="https://support.example.com or mailto:support@example.com" />
        </div>
        <div className="aihub-field">
          <label className="aihub-check">
            <input type="checkbox" checked={form.poweredBy} onChange={(e) => setForm({ ...form, poweredBy: e.target.checked })} /> Show &quot;Powered by&quot;
          </label>
        </div>
      </div>

      <div className="aihub-field">
        <label>Preview</label>
        <div className="aihub-actions">
          <button type="button" className="aihub-btn" style={{ background: `linear-gradient(135deg, ${form.primaryColor}, ${form.accentColor})`, color: "#fff" }}>
            {form.productName || "Product"}
          </button>
          <span className="aihub-badge" style={{ background: `${form.primaryColor}22`, color: form.primaryColor }}>
            Primary
          </span>
        </div>
      </div>

      <div className="aihub-actions">
        <button type="button" className="aihub-btn primary" onClick={() => void save()}>
          Save branding
        </button>
      </div>

      <div className="aihub-grid" style={{ marginTop: 22 }}>
        {logos.map((logo) => {
          const src = brandingAssetUrl(logo.url);
          return (
            <div key={logo.name} className="aihub-field">
              <label htmlFor={`upload-${logo.name}`}>{logo.label}</label>
              {src && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={src} alt={logo.label} style={{ maxHeight: 48, marginBottom: 8, background: logo.name === "logo_dark" ? "#0a0a0a" : "transparent", padding: 4 }} />
              )}
              <input
                id={`upload-${logo.name}`}
                type="file"
                accept=".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml"
                onChange={(e) => upload(logo.name, e.target.files?.[0])}
              />
              <div className="aihub-helper">PNG, JPG or sanitized SVG, up to 512 KB.</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
