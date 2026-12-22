"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { formatDate } from "@/app/components/workspace/data";
import { controlRequest, installTypeLabel, statusBadge, type Customer } from "./control-api";

function useControlData<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      setData(await controlRequest<T>(path));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    }
  }, [path]);
  useEffect(() => {
    const timer = setTimeout(() => void reload(), 0);
    return () => clearTimeout(timer);
  }, [reload]);
  return { data, error, reload };
}

async function post(path: string, body: unknown, message: string) {
  try {
    const res = await controlRequest<Record<string, unknown>>(path, { method: "POST", body });
    toast.success(message);
    return res;
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Action failed");
    return null;
  }
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? <div className="aihub-error">{error}</div> : null;
}

type Release = { id: string; kind: string; name: string; version: string; notes: string | null; channel: string; published_at: string };

export function Releases() {
  const { data, error, reload } = useControlData<{
    platformVersions: Release[];
    agentVersions: { name: string; version: string; image: string | null; created_at: string }[];
    featureFlags: { name: string; description: string | null; enabled: boolean; ring: string }[];
    rollouts: { id: string; ring: string; status: string; name: string; version: string; kind: string; created_at: string }[];
  }>("/api/control/releases");
  const [release, setRelease] = useState({ kind: "platform", name: "platform", version: "", notes: "", image: "" });
  const [rollout, setRollout] = useState({ releaseId: "", ring: "demo" });
  const [flag, setFlag] = useState({ name: "", enabled: false, ring: "all", description: "" });
  const all = [...(data?.platformVersions ?? [])];

  return (
    <>
      <ErrorLine error={error} />
      <div className="aihub-grid">
        <div className="aihub-card">
          <h3>Platform version</h3>
          <div className="hint">Versions of the platform released to workspaces.</div>
          <table className="aihub-table">
            <thead><tr><th>Version</th><th>Channel</th><th>Published</th><th>Notes</th></tr></thead>
            <tbody>
              {(data?.platformVersions ?? []).map((r) => (
                <tr key={r.id}><td>{r.version}</td><td>{r.channel}</td><td>{formatDate(r.published_at)}</td><td>{r.notes ?? "-"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="aihub-card">
          <h3>Agent versions</h3>
          <div className="hint">Versions of each agent.</div>
          <table className="aihub-table">
            <thead><tr><th>Agent</th><th>Version</th><th>Image</th><th>Published</th></tr></thead>
            <tbody>
              {(data?.agentVersions ?? []).map((a) => (
                <tr key={`${a.name}-${a.version}`}><td>{a.name}</td><td>{a.version}</td><td>{a.image ?? "-"}</td><td>{formatDate(a.created_at)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="aihub-card">
          <h3>Feature flags</h3>
          <div className="hint">Flags turn features on for a rollout ring. Licensed features are managed as entitlements on each customer.</div>
          <table className="aihub-table">
            <thead><tr><th>Flag</th><th>Enabled</th><th>Ring</th></tr></thead>
            <tbody>
              {(data?.featureFlags ?? []).map((f) => (
                <tr key={f.name}>
                  <td>{f.name}</td>
                  <td><span className={f.enabled ? "aihub-badge status" : "aihub-badge muted"}>{f.enabled ? "on" : "off"}</span></td>
                  <td>{f.ring}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="aihub-card">
          <h3>Rollouts</h3>
          <div className="hint">Rings: demo workspace, friendly, all.</div>
          <table className="aihub-table">
            <thead><tr><th>Release</th><th>Kind</th><th>Ring</th><th>Status</th><th>Started</th></tr></thead>
            <tbody>
              {(data?.rollouts ?? []).map((r) => (
                <tr key={r.id}><td>{r.name} {r.version}</td><td>{r.kind.replace("_", " ")}</td><td>{r.ring}</td><td>{r.status}</td><td>{formatDate(r.created_at)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="aihub-grid">
        <div className="aihub-card">
          <h3>Publish a release</h3>
          <div className="aihub-field">
            <label htmlFor="rel-kind">Kind</label>
            <select id="rel-kind" value={release.kind} onChange={(e) => setRelease({ ...release, kind: e.target.value, name: e.target.value === "platform" ? "platform" : "" })}>
              <option value="platform">Platform version</option>
              <option value="agent">Agent version</option>
            </select>
          </div>
          <div className="aihub-field">
            <label htmlFor="rel-name">Name</label>
            <input id="rel-name" type="text" value={release.name} onChange={(e) => setRelease({ ...release, name: e.target.value })} />
          </div>
          <div className="aihub-field">
            <label htmlFor="rel-version">Version</label>
            <input id="rel-version" type="text" value={release.version} onChange={(e) => setRelease({ ...release, version: e.target.value })} />
          </div>
          {release.kind === "agent" && (
            <div className="aihub-field">
              <label htmlFor="rel-image">Image</label>
              <input id="rel-image" type="text" value={release.image} onChange={(e) => setRelease({ ...release, image: e.target.value })} />
            </div>
          )}
          <div className="aihub-field">
            <label htmlFor="rel-notes">Notes</label>
            <textarea id="rel-notes" value={release.notes} onChange={(e) => setRelease({ ...release, notes: e.target.value })} />
          </div>
          <button className="aihub-btn primary" type="button" onClick={async () => { if (await post("/api/control/releases", release, "Release published")) void reload(); }}>Publish</button>
        </div>
        <div className="aihub-card">
          <h3>Start a rollout</h3>
          <div className="aihub-field">
            <label htmlFor="ro-release">Platform release</label>
            <select id="ro-release" value={rollout.releaseId} onChange={(e) => setRollout({ ...rollout, releaseId: e.target.value })}>
              <option value="">Choose a release</option>
              {all.map((r) => <option key={r.id} value={r.id}>{r.name} {r.version}</option>)}
            </select>
          </div>
          <div className="aihub-field">
            <label htmlFor="ro-ring">Ring</label>
            <select id="ro-ring" value={rollout.ring} onChange={(e) => setRollout({ ...rollout, ring: e.target.value })}>
              <option value="demo">Demo workspace</option>
              <option value="friendly">Friendly</option>
              <option value="all">All</option>
            </select>
          </div>
          <button className="aihub-btn primary" type="button" disabled={!rollout.releaseId} onClick={async () => { if (await post("/api/control/rollouts", rollout, "Rollout started")) void reload(); }}>Start rollout</button>
        </div>
        <div className="aihub-card">
          <h3>Feature flag</h3>
          <div className="aihub-field">
            <label htmlFor="ff-name">Name</label>
            <input id="ff-name" type="text" value={flag.name} onChange={(e) => setFlag({ ...flag, name: e.target.value })} />
          </div>
          <div className="aihub-field">
            <label htmlFor="ff-ring">Ring</label>
            <select id="ff-ring" value={flag.ring} onChange={(e) => setFlag({ ...flag, ring: e.target.value })}>
              <option value="demo">Demo workspace</option>
              <option value="friendly">Friendly</option>
              <option value="all">All</option>
            </select>
          </div>
          <label className="aihub-check">
            <input type="checkbox" checked={flag.enabled} onChange={(e) => setFlag({ ...flag, enabled: e.target.checked })} /> Enabled
          </label>
          <button className="aihub-btn primary mt-3" type="button" onClick={async () => { if (await post("/api/control/feature-flags", flag, "Feature flag saved")) void reload(); }}>Save flag</button>
        </div>
      </div>
    </>
  );
}

export function Trials() {
  const { data, error, reload } = useControlData<{ trials: Customer[] }>("/api/control/trials");
  const [form, setForm] = useState({ name: "", slug: "", days: 14, ownerEmails: "" });
  const [links, setLinks] = useState<{ email: string; link?: string }[]>([]);
  return (
    <>
      <ErrorLine error={error} />
      <div className="aihub-card">
        <h3>New trial</h3>
        <div className="hint">Trial workspaces are time-boxed and are suspended automatically when the trial ends.</div>
        <div className="aihub-grid">
          <div className="aihub-field">
            <label htmlFor="tr-name">Name</label>
            <input id="tr-name" type="text" placeholder="Acme Corp" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="aihub-field">
            <label htmlFor="tr-slug">Slug</label>
            <input id="tr-slug" type="text" placeholder="acme-trial" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          </div>
          <div className="aihub-field">
            <label htmlFor="tr-days">Days</label>
            <input id="tr-days" type="number" min={1} max={90} value={form.days} onChange={(e) => setForm({ ...form, days: Number(e.target.value) })} />
          </div>
          <div className="aihub-field">
            <label htmlFor="tr-owners">Owner email</label>
            <input id="tr-owners" type="text" value={form.ownerEmails} onChange={(e) => setForm({ ...form, ownerEmails: e.target.value })} />
          </div>
        </div>
        <button
          className="aihub-btn primary"
          type="button"
          disabled={!form.name}
          onClick={async () => {
            const res = await post("/api/control/trials", { ...form, ownerEmails: form.ownerEmails.split(/[,\s]+/).filter(Boolean) }, "Trial workspace created");
            if (res) {
              setLinks((res.invitations as { email: string; link?: string }[]) ?? []);
              void reload();
            }
          }}
        >
          Create trial
        </button>
        {links.filter((l) => l.link).map((l) => (
          <div key={l.email} className="aihub-field mt-3">
            <label>Invitation link for {l.email} (shown once)</label>
            <div className="aihub-code">{l.link}</div>
          </div>
        ))}
      </div>
      <div className="aihub-card">
        <h3>Trials</h3>
        <div className="aihub-table-wrap">
          <table className="aihub-table">
            <thead><tr><th>Workspace</th><th>Install type</th><th>Status</th><th>Trial ends</th></tr></thead>
            <tbody>
              {(data?.trials ?? []).map((t) => (
                <tr key={t.id}><td>{t.name}</td><td>{installTypeLabel(t.installType)}</td><td><span className={statusBadge(t.status)}>{t.status}</span></td><td>{formatDate(t.trialEndsAt)}</td></tr>
              ))}
              {data && !data.trials.length && <tr><td colSpan={4} className="aihub-empty">No trials.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export function Operations() {
  const { data, error } = useControlData<{
    installations: { id: string; install_type: string; version: string | null; last_seen: string | null; health: string | null; workspace: string | null }[];
    logs: { files: string[]; lines: { file: string; line: string }[]; note?: string };
  }>("/api/control/operations");
  const [filter, setFilter] = useState("");
  const lines = (data?.logs.lines ?? []).filter((l) => !filter || l.line.toLowerCase().includes(filter.toLowerCase()) || l.file.includes(filter));
  return (
    <>
      <ErrorLine error={error} />
      <div className="aihub-card">
        <h3>Installations</h3>
        <div className="aihub-table-wrap">
          <table className="aihub-table">
            <thead><tr><th>Workspace</th><th>Install type</th><th>Version</th><th>Health</th><th>Last seen</th></tr></thead>
            <tbody>
              {(data?.installations ?? []).map((i) => (
                <tr key={i.id}><td>{i.workspace ?? "-"}</td><td>{installTypeLabel(i.install_type)}</td><td>{i.version ?? "-"}</td><td>{i.health ?? "-"}</td><td>{formatDate(i.last_seen)}</td></tr>
              ))}
              {data && !data.installations.length && <tr><td colSpan={5} className="aihub-empty">No installations reported.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <div className="aihub-card">
        <h3>Infrastructure logs</h3>
        <div className="hint">Emails, URLs and request bodies are removed before display.</div>
        <div className="aihub-field">
          <input type="search" placeholder="Filter logs" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter logs" />
        </div>
        {data?.logs.note && <div className="aihub-empty">{data.logs.note}</div>}
        <div className="aihub-code" style={{ maxHeight: 480, overflow: "auto" }}>
          {lines.map((l, i) => (
            <div key={i}><span className="aihub-helper">[{l.file}]</span> {l.line}</div>
          ))}
        </div>
      </div>
    </>
  );
}

export function Demo() {
  const { data, error, reload } = useControlData<{
    demos: { id: string; slug: string; name: string; status: string; demo_reset_at: string | null; host: string | null; product_name: string | null; primary_color: string | null; accent_color: string | null; logo_url: string | null }[];
    sampleProject: string;
  }>("/api/control/demo");
  const [preview, setPreview] = useState({ productName: "", primaryColor: "#8664F2", accentColor: "#A05DFF", logoUrl: "" });
  const demo = data?.demos[0];
  return (
    <>
      <ErrorLine error={error} />
      {!demo && data && (
        <div className="aihub-card">
          <h3>Demo workspace</h3>
          <div className="hint">The demo workspace is seeded with the {data.sampleProject} sample project and reset every night.</div>
          <button className="aihub-btn primary" type="button" onClick={async () => { if (await post("/api/control/demo", { name: "Demo", slug: "demo" }, "Demo workspace created")) void reload(); }}>
            Create demo workspace
          </button>
        </div>
      )}
      {demo && (
        <div className="aihub-grid">
          <div className="aihub-card">
            <h3>{demo.name}</h3>
            <div className="hint">
              {demo.host ?? demo.slug} · <span className={statusBadge(demo.status)}>{demo.status}</span> · sample project {data?.sampleProject} · last reset {formatDate(demo.demo_reset_at)}
            </div>
            <p className="aihub-subtitle mb-3">The demo data is reset every night.</p>
            <button className="aihub-btn outline" type="button" onClick={async () => { if (await post(`/api/control/demo/${demo.id}/reset`, {}, "Demo workspace reset")) void reload(); }}>
              Reset now
            </button>
          </div>
          <div className="aihub-card">
            <h3>White-label preview</h3>
            <div className="hint">Preview branding applies to the demo data only.</div>
            {demo.product_name && (
              <div className="aihub-notice" style={{ borderLeft: `4px solid ${demo.primary_color ?? "#8664F2"}` }}>
                Current preview: {demo.product_name}
              </div>
            )}
            <div className="aihub-field">
              <label htmlFor="pv-name">Product name</label>
              <input id="pv-name" type="text" value={preview.productName} onChange={(e) => setPreview({ ...preview, productName: e.target.value })} />
            </div>
            <div className="aihub-grid">
              <div className="aihub-field">
                <label htmlFor="pv-primary">Primary color</label>
                <input id="pv-primary" type="color" value={preview.primaryColor} onChange={(e) => setPreview({ ...preview, primaryColor: e.target.value })} />
              </div>
              <div className="aihub-field">
                <label htmlFor="pv-accent">Accent color</label>
                <input id="pv-accent" type="color" value={preview.accentColor} onChange={(e) => setPreview({ ...preview, accentColor: e.target.value })} />
              </div>
            </div>
            <div className="aihub-field">
              <label htmlFor="pv-logo">Logo URL</label>
              <input id="pv-logo" type="url" value={preview.logoUrl} onChange={(e) => setPreview({ ...preview, logoUrl: e.target.value })} />
            </div>
            <button className="aihub-btn primary" type="button" onClick={async () => { if (await post(`/api/control/demo/${demo.id}/preview`, preview, "Preview applied to the demo workspace")) void reload(); }}>
              Apply preview
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function Audit() {
  const { data, error } = useControlData<{ entries: { id: number; actor_type: string; actor_id: string | null; workspace_id: string | null; action: string; target: string | null; created_at: string }[] }>("/api/control/audit");
  return (
    <div className="aihub-card">
      <h3>Audit log</h3>
      <ErrorLine error={error} />
      <div className="aihub-table-wrap">
        <table className="aihub-table">
          <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Workspace</th><th>Target</th></tr></thead>
          <tbody>
            {(data?.entries ?? []).map((e) => (
              <tr key={e.id}><td>{formatDate(e.created_at)}</td><td>{e.actor_type} {e.actor_id ? e.actor_id.slice(0, 8) : ""}</td><td>{e.action}</td><td>{e.workspace_id ? e.workspace_id.slice(0, 8) : "-"}</td><td>{e.target ?? "-"}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Staff() {
  const { data, error, reload } = useControlData<{ staff: { id: string; email: string; name: string | null; mfa_enabled: boolean; disabled: boolean; last_login: string | null; roles: string[] }[]; roles: string[] }>("/api/control/staff");
  const [form, setForm] = useState({ email: "", name: "", password: "", roles: ["support"] });
  return (
    <>
      <ErrorLine error={error} />
      <div className="aihub-card">
        <h3>Staff</h3>
        <div className="aihub-table-wrap">
          <table className="aihub-table">
            <thead><tr><th>Email</th><th>Name</th><th>Roles</th><th>MFA</th><th>Last sign-in</th></tr></thead>
            <tbody>
              {(data?.staff ?? []).map((s) => (
                <tr key={s.id}><td>{s.email}</td><td>{s.name ?? "-"}</td><td>{s.roles.join(", ").replace(/_/g, " ")}</td><td>{s.mfa_enabled ? "enrolled" : "pending"}</td><td>{formatDate(s.last_login)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="aihub-card">
        <h3>Add staff account</h3>
        <div className="hint">The account enrolls multi-factor authentication at its first sign-in.</div>
        <div className="aihub-grid">
          <div className="aihub-field">
            <label htmlFor="st-email">Email</label>
            <input id="st-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="aihub-field">
            <label htmlFor="st-name">Name</label>
            <input id="st-name" type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="aihub-field">
            <label htmlFor="st-password">Initial password</label>
            <input id="st-password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
        </div>
        <div className="aihub-grid">
          {(data?.roles ?? []).map((r) => (
            <label key={r} className="aihub-check">
              <input type="checkbox" checked={form.roles.includes(r)} onChange={(e) => setForm({ ...form, roles: e.target.checked ? [...form.roles, r] : form.roles.filter((x) => x !== r) })} />
              {r.replace(/_/g, " ")}
            </label>
          ))}
        </div>
        <button
          className="aihub-btn primary mt-3"
          type="button"
          onClick={async () => {
            if (await post("/api/control/staff", form, "Staff account created")) {
              setForm({ email: "", name: "", password: "", roles: ["support"] });
              void reload();
            }
          }}
        >
          Create account
        </button>
      </div>
    </>
  );
}
