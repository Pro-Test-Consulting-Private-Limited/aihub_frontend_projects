"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { formatDate } from "@/app/components/workspace/data";
import { controlRequest, installTypeLabel, statusBadge, type Customer } from "./control-api";

type Summary = {
  byStatus: Record<string, number>;
  byType: Record<string, number>;
  licensesExpiring: { days30: number; days60: number; days90: number };
  offlineInstalls: number;
  versionSpread: Record<string, number>;
  hostedModelQuota: { tokensUsed: number; quota: number };
};

const FEATURES = ["reports", "usage", "cost", "models", "canvas", "sit", "security", "integrations"];

function Tile({ n, t }: { n: React.ReactNode; t: string }) {
  return (
    <div className="aihub-tile">
      <div className="n">{n}</div>
      <div className="t">{t}</div>
    </div>
  );
}

function counts(map: Record<string, number> | undefined) {
  const entries = Object.entries(map ?? {});
  return entries.length ? entries.map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join(", ") : "-";
}

export function CreateWorkspaceWizard({ onCreated, onClose, productDomain = "" }: { onCreated: () => void; onClose: () => void; productDomain?: string }) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    name: "",
    slug: "",
    productName: "",
    primaryColor: "#8664F2",
    accentColor: "#A05DFF",
    ownerEmails: "",
    logo: "",
    signInMethods: [] as string[],
    plan: "standard",
    licenseExpiresAt: "",
    entitlements: Object.fromEntries(FEATURES.map((f) => [f, f !== "security"])) as Record<string, boolean>,
    installType: "shared",
    isolation: "shared",
    modelChoice: "hosted",
  });
  const [result, setResult] = useState<{ invitations: { email: string; link?: string }[]; host: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const steps = ["Workspace", "Branding", "Owners", "Sign-in", "License", "Isolation and models"];
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function create() {
    setBusy(true);
    try {
      const res = await controlRequest<{ invitations: { email: string; link?: string }[]; host: string }>("/api/control/workspaces", {
        method: "POST",
        body: {
          ...form,
          ownerEmails: form.ownerEmails.split(/[,\s]+/).filter(Boolean),
          licenseExpiresAt: form.licenseExpiresAt || undefined,
          entitlements: Object.fromEntries(Object.entries(form.entitlements).map(([k, v]) => [k, { enabled: v }])),
        },
      });
      setResult(res);
      toast.success("Workspace created");
      onCreated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the workspace");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="aihub-card" role="dialog" aria-label="Create workspace">
      <h3>Create workspace</h3>
      <div className="aihub-stepper">
        {steps.map((label, i) => (
          <div key={label} className="aihub-step">
            <div className={`aihub-step ${i < step ? "done" : i === step ? "current" : ""}`}>
              <span className="circle">{i + 1}</span>
              <span className="label">{label}</span>
            </div>
            {i < steps.length - 1 && <span className={`aihub-connector ${i < step ? "done" : ""}`} />}
          </div>
        ))}
      </div>
      {result ? (
        <div>
          <div className="aihub-notice">The workspace is available at {result.host}. Owner invitations were sent.</div>
          {result.invitations
            .filter((inv) => inv.link)
            .map((inv) => (
              <div key={inv.email} className="aihub-field">
                <label>Invitation link for {inv.email} (shown once)</label>
                <div className="aihub-code">{inv.link}</div>
              </div>
            ))}
          <button className="aihub-btn primary" type="button" onClick={onClose}>Done</button>
        </div>
      ) : (
        <>
          {step === 0 && (
            <div className="aihub-grid">
              <div className="aihub-field">
                <label htmlFor="ws-name">Name</label>
                <input id="ws-name" type="text" placeholder="Acme Corp" value={form.name} onChange={(e) => set({ name: e.target.value })} />
              </div>
              <div className="aihub-field">
                <label htmlFor="ws-slug">Slug</label>
                <input id="ws-slug" type="text" placeholder="acme" value={form.slug} onChange={(e) => set({ slug: e.target.value })} />
                <div className="aihub-helper">The workspace address is &lt;slug&gt;.{productDomain || "&lt;product domain&gt;"}.</div>
              </div>
            </div>
          )}
          {step === 1 && (
            <div className="aihub-grid">
              <div className="aihub-field">
                <label htmlFor="ws-product">Product name</label>
                <input id="ws-product" type="text" value={form.productName} onChange={(e) => set({ productName: e.target.value })} />
              </div>
              <div className="aihub-field">
                <label htmlFor="ws-primary">Primary color</label>
                <input id="ws-primary" type="color" value={form.primaryColor} onChange={(e) => set({ primaryColor: e.target.value })} />
              </div>
              <div className="aihub-field">
                <label htmlFor="ws-accent">Accent color</label>
                <input id="ws-accent" type="color" value={form.accentColor} onChange={(e) => set({ accentColor: e.target.value })} />
              </div>
              <div className="aihub-field">
                <label htmlFor="ws-logo">Logo (PNG, JPG or SVG, up to 512 KB)</label>
                <input
                  id="ws-logo"
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return set({ logo: "" });
                    if (file.size > 512 * 1024) {
                      toast.error("Logo must be 512 KB or smaller");
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => set({ logo: String(reader.result ?? "") });
                    reader.readAsDataURL(file);
                  }}
                />
                {form.logo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={form.logo} alt="Logo preview" className="h-[30px] w-auto mt-2" />
                )}
              </div>
            </div>
          )}
          {step === 2 && (
            <div className="aihub-field">
              <label htmlFor="ws-owners">Owner email addresses (1 or 2)</label>
              <input id="ws-owners" type="text" placeholder="owner@acme.example" value={form.ownerEmails} onChange={(e) => set({ ownerEmails: e.target.value })} />
            </div>
          )}
          {step === 3 && (
            <div>
              <div className="aihub-check">Email one-time code is always enabled at the start.</div>
              {["entra", "google", "oidc", "password"].map((m) => (
                <label key={m} className="aihub-check">
                  <input
                    type="checkbox"
                    checked={form.signInMethods.includes(m)}
                    onChange={(e) =>
                      set({ signInMethods: e.target.checked ? [...form.signInMethods, m] : form.signInMethods.filter((x) => x !== m) })
                    }
                  />
                  Offer {m === "entra" ? "Microsoft Entra ID" : m === "oidc" ? "OpenID Connect" : m === "google" ? "Google" : "email and password"} for setup
                </label>
              ))}
            </div>
          )}
          {step === 4 && (
            <div>
              <div className="aihub-grid">
                <div className="aihub-field">
                  <label htmlFor="ws-plan">Plan</label>
                  <select id="ws-plan" value={form.plan} onChange={(e) => set({ plan: e.target.value })}>
                    <option value="standard">Standard</option>
                    <option value="business">Business</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </div>
                <div className="aihub-field">
                  <label htmlFor="ws-expiry">License expiry</label>
                  <input id="ws-expiry" type="text" placeholder="YYYY-MM-DD" value={form.licenseExpiresAt} onChange={(e) => set({ licenseExpiresAt: e.target.value })} />
                </div>
              </div>
              <label>Entitlements</label>
              <div className="aihub-grid">
                {FEATURES.map((f) => (
                  <label key={f} className="aihub-check">
                    <input type="checkbox" checked={form.entitlements[f]} onChange={(e) => set({ entitlements: { ...form.entitlements, [f]: e.target.checked } })} />
                    {f}
                  </label>
                ))}
              </div>
            </div>
          )}
          {step === 5 && (
            <div className="aihub-grid">
              <div className="aihub-field">
                <label htmlFor="ws-install">Install type</label>
                <select id="ws-install" value={form.installType} onChange={(e) => set({ installType: e.target.value })}>
                  <option value="shared">Shared multi-tenant</option>
                  <option value="customer_cloud">Customer cloud</option>
                  <option value="on_prem">On-prem</option>
                </select>
              </div>
              <div className="aihub-field">
                <label htmlFor="ws-isolation">Isolation</label>
                <select id="ws-isolation" value={form.isolation} onChange={(e) => set({ isolation: e.target.value })}>
                  <option value="shared">Shared database</option>
                  <option value="dedicated_database">Dedicated database</option>
                  <option value="dedicated_install">Dedicated install</option>
                </select>
              </div>
              <div className="aihub-field">
                <label htmlFor="ws-model">Model choice</label>
                <select id="ws-model" value={form.modelChoice} onChange={(e) => set({ modelChoice: e.target.value })}>
                  <option value="hosted">Pro-Test hosted</option>
                  <option value="openai_compatible">Customer endpoint</option>
                  <option value="byo_key">Bring your own key</option>
                </select>
              </div>
            </div>
          )}
          <div className="aihub-actions mt-4">
            <button className="aihub-btn ghost" type="button" onClick={step === 0 ? onClose : () => setStep(step - 1)}>
              {step === 0 ? "Cancel" : "Back"}
            </button>
            {step < steps.length - 1 ? (
              <button className="aihub-btn primary" type="button" disabled={step === 0 && !form.name} onClick={() => setStep(step + 1)}>
                Next
              </button>
            ) : (
              <button className="aihub-btn primary" type="button" disabled={busy} onClick={() => void create()}>
                Create workspace
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function LifecycleCard({ customer, roles, onChange, deletionRequest }: {
  customer: Customer;
  roles: string[];
  onChange: () => void;
  deletionRequest: { requested_by: string } | null;
}) {
  const [plan, setPlan] = useState(customer.plan ?? "standard");
  const [expires, setExpires] = useState(customer.licenseExpiresAt ? customer.licenseExpiresAt.slice(0, 10) : "");
  const [version, setVersion] = useState(customer.version ?? "");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const can = (p: "lifecycle" | "license" | "release" | "delete" | "invite") =>
    roles.includes("super_admin") ||
    (p === "lifecycle" && roles.includes("support")) ||
    (p === "invite" && roles.includes("support")) ||
    (p === "license" && (roles.includes("finance") || roles.includes("sales"))) ||
    (p === "release" && roles.includes("release_manager"));

  async function act(path: string, body: unknown, message: string) {
    try {
      const res = await controlRequest<Record<string, unknown>>(`/api/control/workspaces/${customer.id}/${path}`, { method: "POST", body: body ?? {} });
      if (typeof res.link === "string") setInviteLink(res.link);
      toast.success(typeof res.message === "string" ? res.message : message);
      onChange();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    }
  }

  return (
    <div className="aihub-card">
      <h3>
        {customer.name} <span className={statusBadge(customer.status)}>{customer.status}</span>
      </h3>
      <div className="hint">
        {customer.slug} · {installTypeLabel(customer.installType)} · plan {customer.plan ?? "-"} · license expires {formatDate(customer.licenseExpiresAt)} · version {customer.version ?? "-"}
      </div>
      {customer.deleteAfter && <div className="aihub-notice">Deletion scheduled for {formatDate(customer.deleteAfter)}. Owners have been notified.</div>}
      {deletionRequest && <div className="aihub-notice">Deletion is waiting for approval by a second staff member.</div>}
      <div className="aihub-actions mb-4">
        {can("lifecycle") && customer.status === "active" && (
          <button className="aihub-btn ghost" type="button" onClick={() => void act("suspend", {}, "Workspace suspended")}>Suspend</button>
        )}
        {can("lifecycle") && customer.status === "suspended" && !customer.deleteAfter && (
          <button className="aihub-btn ghost" type="button" onClick={() => void act("resume", {}, "Workspace resumed")}>Resume</button>
        )}
      </div>
      {can("license") && (
        <div className="aihub-grid">
          <div className="aihub-field">
            <label htmlFor="lc-plan">Plan</label>
            <select id="lc-plan" value={plan} onChange={(e) => setPlan(e.target.value)}>
              {["trial", "standard", "business", "enterprise"].map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <button className="aihub-btn outline small mt-2" type="button" onClick={() => void act("plan", { plan }, "Plan changed")}>Change plan</button>
          </div>
          <div className="aihub-field">
            <label htmlFor="lc-exp">License expiry</label>
            <input id="lc-exp" type="text" placeholder="YYYY-MM-DD" value={expires} onChange={(e) => setExpires(e.target.value)} />
            <button className="aihub-btn outline small mt-2" type="button" onClick={() => void act("license", { expiresAt: expires }, "License extended")}>Extend license</button>
          </div>
        </div>
      )}
      {can("release") && (
        <div className="aihub-field">
          <label htmlFor="lc-version">Version</label>
          <input id="lc-version" type="text" value={version} onChange={(e) => setVersion(e.target.value)} />
          <button className="aihub-btn outline small mt-2" type="button" onClick={() => void act("version", { version }, "Version set")}>Set version</button>
        </div>
      )}
      {can("invite") && customer.activeOwners === 0 && (
        <div className="aihub-field">
          <label htmlFor="lc-invite">Re-send owner invitation</label>
          <input id="lc-invite" type="email" placeholder="owner@acme.example" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
          <button className="aihub-btn outline small mt-2" type="button" onClick={() => void act("owner-invite", { email: inviteEmail }, "Owner invitation sent")}>Send invitation</button>
          {inviteLink && <div className="aihub-code mt-2">{inviteLink}</div>}
        </div>
      )}
      {can("delete") && (
        <div className="aihub-actions">
          {!deletionRequest && !customer.deleteAfter && (
            <button
              className="aihub-btn danger"
              type="button"
              onClick={() => {
                if (window.confirm(`Request deletion of ${customer.name}? A second approver must approve it. Data is kept for 14 days.`)) void act("delete", {}, "Deletion requested");
              }}
            >
              Request deletion
            </button>
          )}
          {deletionRequest && (
            <button className="aihub-btn danger" type="button" onClick={() => void act("delete/approve", {}, "Deletion approved")}>Approve deletion</button>
          )}
          {(deletionRequest || customer.deleteAfter) && (
            <button className="aihub-btn ghost" type="button" onClick={() => void act("delete/cancel", {}, "Deletion cancelled")}>Cancel deletion</button>
          )}
        </div>
      )}
    </div>
  );
}

type Entitlement = { feature: string; enabled: boolean; valid_until: string | null; limits: Record<string, unknown> };

const MAPPED_FEATURES = [
  { feature: "cicd.page", label: "CI/CD page (was cicdPageTrial)" },
  { feature: "cicd.canvas", label: "CI/CD on canvas (was cicdCanvasTrial)" },
  { feature: "cicd.pipeline", label: "CI/CD pipeline (was cicdPipelineTrial)" },
  { feature: "git_sync", label: "GitHub sync (was gitSyncEnabled)" },
];

function EntitlementsCard({ customer, entitlements, onChange }: { customer: Customer; entitlements: Entitlement[]; onChange: () => void }) {
  const features = [...FEATURES, ...MAPPED_FEATURES.map((f) => f.feature)];
  const initial = Object.fromEntries(features.map((f) => [f, entitlements.find((e) => e.feature === f)?.enabled ?? false]));
  const [values, setValues] = useState<Record<string, boolean>>(initial);
  const [busy, setBusy] = useState(false);
  const label = (f: string) => MAPPED_FEATURES.find((m) => m.feature === f)?.label ?? f;

  async function save() {
    setBusy(true);
    try {
      await controlRequest(`/api/control/workspaces/${customer.id}/entitlements`, {
        method: "POST",
        body: { entitlements: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { enabled: v }])) },
      });
      toast.success("Entitlements saved");
      onChange();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save entitlements");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="aihub-card">
      <h3>Entitlements for {customer.name}</h3>
      <div className="hint">Licensed features of this workspace. Saving asks for your password and authentication code.</div>
      <div className="aihub-grid">
        {features.map((f) => (
          <label key={f} className="aihub-check">
            <input type="checkbox" checked={Boolean(values[f])} onChange={(e) => setValues({ ...values, [f]: e.target.checked })} />
            {label(f)}
          </label>
        ))}
      </div>
      <button className="aihub-btn primary mt-3" type="button" disabled={busy} onClick={() => void save()}>Save entitlements</button>
    </div>
  );
}

type Mapping = { setting: string; home: "feature_flag" | "entitlement" | "workspace_setting"; name: string; changedIn: string };

function SettingsMappingCard({ productDomain }: { productDomain: string }) {
  const [mapping, setMapping] = useState<Mapping[]>([]);
  useEffect(() => {
    const timer = setTimeout(() => {
      controlRequest<{ mapping: Mapping[] }>("/api/control/settings-mapping").then((r) => setMapping(r.mapping)).catch(() => undefined);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  const home = (h: Mapping["home"]) => (h === "feature_flag" ? "Platform feature flag" : h === "entitlement" ? "Per-workspace entitlement" : "Workspace-owner setting");
  if (!mapping.length) return null;
  return (
    <div className="aihub-card">
      <h3>Settings from the old operations dashboard</h3>
      <div className="hint">New workspaces are available at &lt;slug&gt;.{productDomain || "&lt;product domain&gt;"}.</div>
      <div className="aihub-table-wrap">
        <table className="aihub-table">
          <thead><tr><th>Old setting</th><th>Now</th><th>Name</th><th>Changed in</th></tr></thead>
          <tbody>
            {mapping.map((m) => (
              <tr key={m.setting}><td>{m.setting}</td><td>{home(m.home)}</td><td>{m.name}</td><td>{m.changedIn}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function Customers({ productDomain = "" }: { productDomain?: string }) {
  const [data, setData] = useState<{ customers: Customer[]; summary: Summary } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ deletionRequest: { requested_by: string } | null; entitlements: Entitlement[] } | null>(null);
  const [creating, setCreating] = useState(false);
  const [roles, setRoles] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await controlRequest("/api/control/customers"));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load customers");
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
      controlRequest<{ user: { roles: string[] } }>("/control/auth/me").then((r) => setRoles(r.user.roles)).catch(() => undefined);
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (!selected) return;
    const timer = setTimeout(() => {
      controlRequest<{ deletionRequest: { requested_by: string } | null; entitlements: Entitlement[] }>(`/api/control/workspaces/${selected}`)
        .then(setDetail)
        .catch(() => setDetail(null));
    }, 0);
    return () => clearTimeout(timer);
  }, [selected, data]);

  const current = data?.customers.find((c) => c.id === selected) ?? null;
  const s = data?.summary;

  return (
    <>
      <div className="aihub-tiles">
        <Tile n={data?.customers.length ?? "-"} t="Workspaces" />
        <Tile n={counts(s?.byStatus)} t="By status" />
        <Tile n={counts(s?.byType && Object.fromEntries(Object.entries(s.byType).map(([k, v]) => [installTypeLabel(k), v])))} t="By install type" />
        <Tile n={s ? `${s.licensesExpiring.days30} / ${s.licensesExpiring.days60} / ${s.licensesExpiring.days90}` : "-"} t="Licenses expiring in 30 / 60 / 90 days" />
        <Tile n={s?.offlineInstalls ?? "-"} t="Offline installs" />
        <Tile n={counts(s?.versionSpread)} t="Version spread" />
        <Tile n={s ? `${s.hostedModelQuota.tokensUsed.toLocaleString()} / ${s.hostedModelQuota.quota.toLocaleString()}` : "-"} t="Hosted-model tokens this month / quota" />
      </div>
      <div className="aihub-actions mb-4">
        {(roles.includes("super_admin") || roles.includes("sales")) && !creating && (
          <button className="aihub-btn primary" type="button" onClick={() => setCreating(true)}>Create workspace</button>
        )}
      </div>
      {creating && <CreateWorkspaceWizard productDomain={productDomain} onCreated={() => void load()} onClose={() => setCreating(false)} />}
      <div className="aihub-card">
        <h3>Customers</h3>
        <div className="hint">Usage figures appear only for workspaces that share usage data.</div>
        {error && <div className="aihub-error">{error}</div>}
        <div className="aihub-table-wrap">
          <table className="aihub-table">
            <thead>
              <tr>
                <th>Workspace</th><th>Install type</th><th>Status</th><th>Plan</th><th>License expiry</th><th>Version</th><th>Health</th>
                <th>Users</th><th>Projects</th><th>Runs 30d</th><th>Last active</th>
              </tr>
            </thead>
            <tbody>
              {(data?.customers ?? []).map((c) => (
                <tr key={c.id} onClick={() => setSelected(c.id)} style={{ cursor: "pointer", background: c.id === selected ? "var(--tint)" : undefined }}>
                  <td>
                    <b>{c.name}</b>
                    {c.isDemo && <span className="aihub-badge domain ml-2">demo</span>}
                    <div className="aihub-helper">{c.slug}</div>
                  </td>
                  <td>{installTypeLabel(c.installType)}</td>
                  <td><span className={statusBadge(c.status)}>{c.status}</span></td>
                  <td>{c.plan ?? "-"}</td>
                  <td>{formatDate(c.licenseExpiresAt)}</td>
                  <td>{c.version ?? "-"}</td>
                  <td>{c.health ?? "-"}</td>
                  {c.usage === "Not shared" ? (
                    <td colSpan={4}><span className="aihub-badge muted">Not shared</span></td>
                  ) : (
                    <>
                      <td>{c.usage.users}</td>
                      <td>{c.usage.projects ?? "-"}</td>
                      <td>{c.usage.runs30d ?? "-"}</td>
                      <td>{formatDate(c.usage.lastActive)}</td>
                    </>
                  )}
                </tr>
              ))}
              {data && !data.customers.length && (
                <tr><td colSpan={11} className="aihub-empty">No workspaces yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {current && (
        <LifecycleCard key={current.id + current.status + String(current.deleteAfter)} customer={current} roles={roles} onChange={() => void load()} deletionRequest={detail?.deletionRequest ?? null} />
      )}
      {current && (roles.includes("super_admin") || roles.includes("finance") || roles.includes("sales")) && (
        <EntitlementsCard key={`ent-${current.id}-${JSON.stringify(detail?.entitlements ?? [])}`} customer={current} entitlements={detail?.entitlements ?? []} onChange={() => { void load(); setSelected(current.id); }} />
      )}
      <SettingsMappingCard productDomain={productDomain} />
    </>
  );
}
