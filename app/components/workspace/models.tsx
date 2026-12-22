"use client";

import { useEffect, useState } from "react";
import { platformRequest } from "@/app/lib/platform-session";
import { getPlatformToken } from "@/app/lib/platform-session";
import { formatDate, LoadState, runAction, usePlatformData, type WorkspaceInfo } from "./data";

type Profile = {
  id: string;
  name: string;
  source: "hosted" | "openai_compatible" | "byo_key";
  baseUrl: string | null;
  model: string;
  hasKey: boolean;
  pricePerMillionInput: number | null;
  pricePerMillionOutput: number | null;
  approved: boolean;
  platform: boolean;
};
type Binding = { id: string; project_id: string | null; feature: string; model_profile_id: string; override_by: string | null };
type Run = { id: string; model_profile_id: string; feature: string; result: "pass" | "warnings" | "fail"; details: Record<string, unknown>; created_at: string };
type Models = { features: string[]; profiles: Profile[]; bindings: Binding[]; fitmentRuns: Run[] };

const FEATURE_LABELS: Record<string, string> = {
  sit: "SIT",
  clarification: "Clarification",
  test_suite: "Test-suite generation",
  api_agent: "API agent",
};

const SOURCE_LABELS: Record<string, string> = {
  hosted: "Pro-Test hosted",
  openai_compatible: "Customer OpenAI-compatible endpoint",
  byo_key: "Bring your own provider key",
};

export function hasPermission(info: WorkspaceInfo | null, permission: string) {
  return Boolean(info?.me.grants.some((g) => g.permission === permission || g.permission === "*" || (g.permission.endsWith(".*") && permission.startsWith(g.permission.slice(0, -1)))));
}

export default function Models() {
  const models = usePlatformData<Models>("/api/workspace/models");
  const info = usePlatformData<WorkspaceInfo>("/api/workspace");
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [projectId, setProjectId] = useState("");
  const [form, setForm] = useState({ name: "", source: "openai_compatible", baseUrl: "", model: "", apiKey: "", pricePerMillionInput: "", pricePerMillionOutput: "" });
  const [fitmentFeature, setFitmentFeature] = useState("sit");
  const [override, setOverride] = useState(false);

  useEffect(() => {
    void (async () => {
      const token = await getPlatformToken();
      const res = await fetch("/api/projects", { headers: token ? { authorization: `Bearer ${token}` } : {} });
      if (res.ok) {
        const rows = (await res.json()) as { id: string | number; name: string }[];
        setProjects(rows.map((r) => ({ id: String(r.id), name: r.name })));
      }
    })();
  }, []);

  const canManage = hasPermission(info.data, "models.manage");
  const canSelect = hasPermission(info.data, "models.select");
  const isOwner = Boolean(info.data?.me.grants.some((g) => g.permission === "*"));
  const data = models.data;

  const add = () =>
    runAction(async () => {
      await platformRequest("/api/workspace/models", {
        body: {
          ...form,
          apiKey: form.apiKey || undefined,
          pricePerMillionInput: form.pricePerMillionInput === "" ? null : Number(form.pricePerMillionInput),
          pricePerMillionOutput: form.pricePerMillionOutput === "" ? null : Number(form.pricePerMillionOutput),
        },
      });
      setForm({ ...form, name: "", baseUrl: "", model: "", apiKey: "", pricePerMillionInput: "", pricePerMillionOutput: "" });
      await models.reload();
    }, "Model added. Run the fitment check before binding it.");

  const fitment = (profile: Profile) =>
    runAction(async () => {
      const res = await platformRequest<{ result: string }>(`/api/workspace/models/${profile.id}/fitment`, { body: { feature: fitmentFeature } });
      await models.reload();
      if (res.result === "fail") throw new Error("Fitment check failed");
    }, "Fitment check finished");

  const bind = (feature: string, profileId: string) =>
    runAction(async () => {
      await platformRequest("/api/workspace/models/bindings", {
        method: "PUT",
        body: { feature, modelProfileId: profileId, projectId: projectId || null, override: override || undefined },
      });
      await models.reload();
    }, "Model binding saved");

  const nameOf = (id: string) => data?.profiles.find((p) => p.id === id)?.name ?? id;
  const bindingFor = (feature: string) =>
    data?.bindings.find((b) => b.feature === feature && (projectId ? b.project_id === projectId : !b.project_id)) ??
    data?.bindings.find((b) => b.feature === feature && !b.project_id);

  return (
    <>
      <div className="aihub-card">
        <h3>Models by feature</h3>
        <div className="hint">A project binding takes precedence over the workspace binding, which takes precedence over the platform default.</div>
        <LoadState loading={models.loading && !data} error={models.error} />
        <div className="aihub-field" style={{ maxWidth: 360 }}>
          <label htmlFor="binding-scope">Scope</label>
          <select id="binding-scope" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Whole workspace</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                Project: {p.name}
              </option>
            ))}
          </select>
        </div>
        {data && (
          <div className="aihub-table-wrap">
            <table className="aihub-table">
              <thead>
                <tr>
                  <th>Feature</th>
                  <th>Model in use</th>
                  <th>Choose model</th>
                </tr>
              </thead>
              <tbody>
                {data.features.map((feature) => {
                  const binding = bindingFor(feature);
                  const allowed = projectId ? canSelect : canManage && canSelect;
                  return (
                    <tr key={feature}>
                      <td>{FEATURE_LABELS[feature] ?? feature}</td>
                      <td>
                        {binding ? nameOf(binding.model_profile_id) : "Platform default"}
                        {binding?.project_id && <span className="aihub-badge domain" style={{ marginLeft: 6 }}>Project</span>}
                        {binding?.override_by && <span className="aihub-badge warn" style={{ marginLeft: 6 }}>Owner override</span>}
                      </td>
                      <td>
                        <select
                          aria-label={`Model for ${FEATURE_LABELS[feature] ?? feature}`}
                          disabled={!allowed}
                          value={binding?.model_profile_id ?? ""}
                          onChange={(e) => e.target.value && void bind(feature, e.target.value)}
                        >
                          <option value="">Choose a model</option>
                          {data.profiles.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.model}){p.approved || p.platform ? "" : " - fitment not passed"}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {isOwner && (
          <label className="aihub-check" style={{ marginTop: 10 }}>
            <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} /> Bind a model that has not passed fitment (owner override, recorded in the audit log)
          </label>
        )}
      </div>

      <div className="aihub-card">
        <h3>Available models</h3>
        <div className="aihub-field" style={{ maxWidth: 300 }}>
          <label htmlFor="fitment-feature">Fitment feature</label>
          <select id="fitment-feature" value={fitmentFeature} onChange={(e) => setFitmentFeature(e.target.value)}>
            {(data?.features ?? Object.keys(FEATURE_LABELS)).map((f) => (
              <option key={f} value={f}>
                {FEATURE_LABELS[f] ?? f}
              </option>
            ))}
          </select>
        </div>
        <div className="aihub-table-wrap">
          <table className="aihub-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Source</th>
                <th>Model</th>
                <th>Endpoint</th>
                <th>Key</th>
                <th>Latest fitment</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(data?.profiles ?? []).map((p) => {
                const latest = data?.fitmentRuns.find((r) => r.model_profile_id === p.id && r.feature === fitmentFeature);
                return (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>{SOURCE_LABELS[p.source] ?? p.source}</td>
                    <td>{p.model}</td>
                    <td>{p.baseUrl ?? "-"}</td>
                    <td>{p.hasKey ? "Stored" : "-"}</td>
                    <td>
                      {latest ? (
                        <span className={`aihub-badge ${latest.result === "pass" ? "status" : latest.result === "warnings" ? "warn" : "fail"}`}>
                          {latest.result === "pass" ? "Pass" : latest.result === "warnings" ? "Warnings" : "Fail"}
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td>
                      {canManage && (
                        <button type="button" className="aihub-btn outline small" onClick={() => void fitment(p)}>
                          Run fitment check
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {canManage && (
        <div className="aihub-card">
          <h3>Add a model</h3>
          <div className="hint">Provider keys are write-only and encrypted with the workspace key.</div>
          <div className="aihub-grid">
            <div className="aihub-field">
              <label htmlFor="model-name">Name</label>
              <input id="model-name" type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="aihub-field">
              <label htmlFor="model-source">Source</label>
              <select id="model-source" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                <option value="openai_compatible">Customer OpenAI-compatible endpoint</option>
                <option value="byo_key">Bring your own provider key</option>
              </select>
            </div>
            <div className="aihub-field">
              <label htmlFor="model-url">Endpoint URL</label>
              <input id="model-url" type="url" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} placeholder={form.source === "byo_key" ? "https://api.openai.com/v1" : "https://models.example.com/v1"} />
            </div>
            <div className="aihub-field">
              <label htmlFor="model-id">Model</label>
              <input id="model-id" type="text" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
            </div>
            <div className="aihub-field">
              <label htmlFor="model-key">API key</label>
              <input id="model-key" type="password" autoComplete="new-password" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
            </div>
            <div className="aihub-field">
              <label htmlFor="model-price-in">Price per million input tokens</label>
              <input id="model-price-in" type="number" min="0" step="0.01" value={form.pricePerMillionInput} onChange={(e) => setForm({ ...form, pricePerMillionInput: e.target.value })} />
            </div>
            <div className="aihub-field">
              <label htmlFor="model-price-out">Price per million output tokens</label>
              <input id="model-price-out" type="number" min="0" step="0.01" value={form.pricePerMillionOutput} onChange={(e) => setForm({ ...form, pricePerMillionOutput: e.target.value })} />
            </div>
          </div>
          <button type="button" className="aihub-btn primary" disabled={!form.name || !form.model} onClick={() => void add()}>
            Add model
          </button>
        </div>
      )}

      {data && data.fitmentRuns.length > 0 && (
        <div className="aihub-card">
          <h3>Fitment checks</h3>
          <div className="hint">Checks use synthetic prompts: connection and latency, context size, structured JSON reliability, a golden set for the feature and a cost estimate.</div>
          <div className="aihub-table-wrap">
            <table className="aihub-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Model</th>
                  <th>Feature</th>
                  <th>Result</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {data.fitmentRuns.map((r) => (
                  <tr key={r.id}>
                    <td>{formatDate(r.created_at)}</td>
                    <td>{nameOf(r.model_profile_id)}</td>
                    <td>{FEATURE_LABELS[r.feature] ?? r.feature}</td>
                    <td>
                      <span className={`aihub-badge ${r.result === "pass" ? "status" : r.result === "warnings" ? "warn" : "fail"}`}>
                        {r.result === "pass" ? "Pass" : r.result === "warnings" ? "Warnings" : "Fail"}
                      </span>
                    </td>
                    <td>
                      <pre className="aihub-code">{JSON.stringify(r.details, null, 2)}</pre>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
