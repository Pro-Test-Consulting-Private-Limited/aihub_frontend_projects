"use client";

import { useState } from "react";
import { platformRequest } from "@/app/lib/platform-session";
import { LoadState, runAction, usePlatformData } from "./data";

type Settings = {
  notesCarryOver: boolean;
  notesWithoutQuestions: boolean;
  securityCheckEnabled: Record<string, boolean>;
  gitSyncServiceUserId: string;
  gitSyncDefaultRepo: string;
  gitSyncDefaultBranch: string;
};

type Data = {
  settings: Settings;
  entitlements: Record<string, boolean>;
  featureFlags: Record<string, boolean>;
  canEdit: boolean;
};

const ENTITLEMENT_LABELS: Record<string, string> = {
  "cicd.page": "CI/CD page",
  "cicd.canvas": "CI/CD on canvas",
  "cicd.pipeline": "CI/CD pipeline",
  git_sync: "GitHub sync",
};

export default function FeatureSettings() {
  const data = usePlatformData<Data>("/api/workspace/feature-settings");
  const [edits, setEdits] = useState<Settings | null>(null);
  const form = edits ?? data.data?.settings ?? null;
  const setForm = setEdits;

  const editable = Boolean(data.data?.canEdit);
  const save = () =>
    runAction(async () => {
      if (!form) return;
      await platformRequest("/api/workspace/feature-settings", { method: "PUT", body: { settings: form } });
      await data.reload();
    }, "Feature settings saved");

  return (
    <>
      <div className="aihub-card">
        <h3>Features</h3>
        <div className="hint">Settings for this workspace. Workspace owners can change them.</div>
        <LoadState loading={data.loading && !data.data} error={data.error} />
        {form && (
          <>
            <label className="aihub-check">
              <input type="checkbox" disabled={!editable} checked={form.notesCarryOver} onChange={(e) => setForm({ ...form, notesCarryOver: e.target.checked })} />
              Carry ticket notes over to new canvases
            </label>
            <label className="aihub-check">
              <input type="checkbox" disabled={!editable} checked={form.notesWithoutQuestions} onChange={(e) => setForm({ ...form, notesWithoutQuestions: e.target.checked })} />
              Show notes for tickets without questions
            </label>
            {Object.keys(form.securityCheckEnabled ?? {}).length > 0 && (
              <div className="aihub-field mt-3">
                <label>Live security checks</label>
                <div className="aihub-grid">
                  {Object.entries(form.securityCheckEnabled).map(([name, enabled]) => (
                    <label key={name} className="aihub-check">
                      <input
                        type="checkbox"
                        disabled={!editable}
                        checked={enabled}
                        onChange={(e) => setForm({ ...form, securityCheckEnabled: { ...form.securityCheckEnabled, [name]: e.target.checked } })}
                      />
                      {name}
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div className="aihub-grid mt-3">
              <div className="aihub-field">
                <label htmlFor="fs-user">GitHub sync service user</label>
                <input id="fs-user" type="text" disabled={!editable} value={form.gitSyncServiceUserId} onChange={(e) => setForm({ ...form, gitSyncServiceUserId: e.target.value })} />
              </div>
              <div className="aihub-field">
                <label htmlFor="fs-repo">Default GitHub repository</label>
                <input id="fs-repo" type="text" disabled={!editable} placeholder="owner/repo" value={form.gitSyncDefaultRepo} onChange={(e) => setForm({ ...form, gitSyncDefaultRepo: e.target.value })} />
              </div>
              <div className="aihub-field">
                <label htmlFor="fs-branch">Default GitHub branch</label>
                <input id="fs-branch" type="text" disabled={!editable} value={form.gitSyncDefaultBranch} onChange={(e) => setForm({ ...form, gitSyncDefaultBranch: e.target.value })} />
              </div>
            </div>
            {editable && <button className="aihub-btn primary" type="button" onClick={() => void save()}>Save</button>}
          </>
        )}
      </div>
      {data.data && (
        <div className="aihub-card">
          <h3>Licensed features</h3>
          <div className="hint">These features are part of the workspace license and are managed by Pro-Test.</div>
          <div className="aihub-grid">
            {Object.entries(data.data.entitlements).map(([feature, enabled]) => (
              <div key={feature} className="aihub-check">
                {ENTITLEMENT_LABELS[feature] ?? feature}{" "}
                <span className={enabled ? "aihub-badge status" : "aihub-badge muted"}>{enabled ? "on" : "off"}</span>
              </div>
            ))}
            <div className="aihub-check">
              Live security checks{" "}
              <span className={data.data.featureFlags["security.live_checks"] === false ? "aihub-badge muted" : "aihub-badge status"}>
                {data.data.featureFlags["security.live_checks"] === false ? "off" : "on"}
              </span>
            </div>
            <div className="aihub-check">
              Passive Canvas posture{" "}
              <span className={data.data.featureFlags["security.posture_passive"] ? "aihub-badge status" : "aihub-badge muted"}>
                {data.data.featureFlags["security.posture_passive"] ? "on" : "off"}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
