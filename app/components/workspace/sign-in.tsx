"use client";

import { useEffect, useState } from "react";
import { useMsal } from "@azure/msal-react";
import { platformRequest } from "@/app/lib/platform-session";
import { loginRequest } from "@/app/lib/msal";
import { formatDate, LoadState, runAction, usePlatformData, type Role } from "./data";

type Method = { type: string; enabled: boolean; enforced: boolean; testedAt: string | null; configured: boolean };

type Policy = {
  mode: "invite_only" | "allowed_domains";
  allowedDomains: string[];
  verifiedDomains: string[];
  requireSso: boolean;
  requireMfa: boolean;
  ownerEmailRecovery: boolean;
};

type Mapping = { id: string; provider: string; claim_type: string; claim_value: string; role_id: string };

const METHOD_LABELS: Record<string, string> = {
  email_code: "Email one-time code",
  entra: "Microsoft Entra ID",
  google: "Google",
  oidc: "Custom OpenID Connect",
  password: "Email and password",
  saml: "SAML",
};

const ALL_METHODS = ["email_code", "entra", "google", "oidc", "password"];

export default function SignInSettings() {
  const methods = usePlatformData<{ methods: Method[] }>("/auth/admin/methods");
  const policy = usePlatformData<Policy>("/auth/admin/policy");
  const mappings = usePlatformData<{ mappings: Mapping[] }>("/auth/admin/role-mappings");
  const roles = usePlatformData<{ roles: Role[] }>("/api/workspace/roles");
  const { instance } = useMsal();

  const [configFor, setConfigFor] = useState<string | null>(null);
  const [config, setConfig] = useState<Record<string, string>>({});
  const [consentUrl, setConsentUrl] = useState<string | null>(null);
  const [testId, setTestId] = useState<{ type: string; id: string } | null>(null);
  const [domainInput, setDomainInput] = useState("");
  const [records, setRecords] = useState<Record<string, string>>({});
  const [mapping, setMapping] = useState({ provider: "entra", claimType: "roles", claimValue: "", roleId: "" });

  useEffect(() => {
    const domains = policy.data?.allowedDomains;
    if (!domains) return;
    const timer = setTimeout(() => setDomainInput(domains.join(", ")), 0);
    return () => clearTimeout(timer);
  }, [policy.data]);

  const list: Method[] = ALL_METHODS.map(
    (type) => methods.data?.methods.find((m) => m.type === type) ?? { type, enabled: false, enforced: false, testedAt: null, configured: false },
  );

  const setEnabled = (m: Method, enabled: boolean) =>
    runAction(async () => {
      await platformRequest(`/auth/admin/methods/${m.type}`, { method: "PUT", body: { enabled } });
      await methods.reload();
    }, enabled ? `${METHOD_LABELS[m.type]} enabled` : `${METHOD_LABELS[m.type]} disabled`);

  const saveConfig = () =>
    runAction(async () => {
      if (!configFor) return;
      const body: Record<string, unknown> = { ...config, enabled: true };
      if (configFor === "entra" && !config.mode) body.mode = "authorization_code";
      const res = await platformRequest<{ adminConsentUrl?: string }>(`/auth/admin/methods/${configFor}`, { method: "PUT", body: { config: body, enabled: true } });
      setConsentUrl(res.adminConsentUrl ?? null);
      setConfigFor(null);
      setConfig({});
      await methods.reload();
    }, "Sign-in method saved");

  const startTest = (m: Method) =>
    runAction(async () => {
      const res = await platformRequest<{ testId: string }>(`/auth/admin/methods/${m.type}/test`, { body: {} });
      setTestId({ type: m.type, id: res.testId });
      if (["google", "oidc"].includes(m.type) || (m.type === "entra" && config.mode === "authorization_code")) {
        window.open(`/platform/auth/${m.type}/start?test=${encodeURIComponent(res.testId)}`, "_blank", "noopener");
      } else if (m.type === "email_code" || m.type === "password") {
        window.open(`/login/test?test=${encodeURIComponent(res.testId)}&method=${m.type}`, "_blank", "noopener");
      }
    });

  const testEntraExchange = (id: string) =>
    runAction(async () => {
      const result = await instance.loginPopup(loginRequest);
      await platformRequest("/auth/entra/exchange", { auth: false, body: { idToken: result.idToken, testId: id, testSession: `popup-${Date.now()}` } });
      setTestId(null);
      await methods.reload();
    }, "Test sign-in passed");

  const enforce = (m: Method, enforced: boolean) =>
    runAction(async () => {
      await platformRequest(`/auth/admin/methods/${m.type}/enforce`, { body: { enforced } });
      await methods.reload();
    }, enforced ? "Method enforced" : "Enforcement removed");

  const savePolicy = (change: Partial<Policy>) =>
    runAction(async () => {
      const res = await platformRequest<{ domainRecords: Record<string, string> }>("/auth/admin/policy", { method: "PUT", body: change });
      if (res.domainRecords) setRecords(res.domainRecords);
      await policy.reload();
    }, "Sign-in policy saved");

  const verifyDomain = (domain: string) =>
    runAction(async () => {
      await platformRequest("/auth/admin/policy/verify-domain", { body: { domain } });
      await policy.reload();
    }, `${domain} verified`);

  const addMapping = () =>
    runAction(async () => {
      await platformRequest("/auth/admin/role-mappings", { body: mapping });
      setMapping({ ...mapping, claimValue: "" });
      await mappings.reload();
    }, "Role mapping added");

  const removeMapping = (id: string) =>
    runAction(async () => {
      await platformRequest(`/auth/admin/role-mappings/${id}`, { method: "DELETE" });
      await mappings.reload();
    }, "Role mapping removed");

  return (
    <>
      <div className="aihub-card">
        <h3>Sign-in methods</h3>
        <div className="hint">
          At least one method stays enabled. A new method must pass a test sign-in in a separate session before it can be enforced. SAML is planned for a later release.
        </div>
        <LoadState loading={methods.loading && !methods.data} error={methods.error} />
        <div className="aihub-table-wrap">
          <table className="aihub-table">
            <thead>
              <tr>
                <th>Method</th>
                <th>Status</th>
                <th>Test sign-in</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.type}>
                  <td>{METHOD_LABELS[m.type] ?? m.type}</td>
                  <td>
                    <span className={`aihub-badge ${m.enabled ? "status" : "muted"}`}>{m.enabled ? (m.enforced ? "Enforced" : "Enabled") : "Disabled"}</span>
                  </td>
                  <td>{m.testedAt ? `Passed ${formatDate(m.testedAt)}` : "Not tested"}</td>
                  <td>
                    <div className="aihub-actions">
                      {["entra", "google", "oidc"].includes(m.type) && (
                        <button
                          type="button"
                          className="aihub-btn ghost small"
                          onClick={() => {
                            setConfigFor(m.type);
                            setConfig(m.type === "entra" ? { mode: "authorization_code" } : {});
                          }}
                        >
                          Configure
                        </button>
                      )}
                      <button type="button" className="aihub-btn outline small" onClick={() => void setEnabled(m, !m.enabled)}>
                        {m.enabled ? "Disable" : "Enable"}
                      </button>
                      <button type="button" className="aihub-btn ghost small" disabled={!m.enabled} onClick={() => void startTest(m)}>
                        Test sign-in
                      </button>
                      <button type="button" className="aihub-btn ghost small" disabled={!m.enabled || (!m.testedAt && !m.enforced)} onClick={() => void enforce(m, !m.enforced)}>
                        {m.enforced ? "Stop enforcing" : "Enforce"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {testId && (
          <div className="aihub-notice">
            Test sign-in for {METHOD_LABELS[testId.type]} started. Complete it in a separate window.
            {testId.type === "entra" && (
              <button type="button" className="aihub-btn primary small" style={{ marginLeft: 10 }} onClick={() => void testEntraExchange(testId.id)}>
                Open Microsoft test sign-in
              </button>
            )}
            <button type="button" className="aihub-btn ghost small" style={{ marginLeft: 10 }} onClick={() => void methods.reload()}>
              Refresh status
            </button>
          </div>
        )}
        {consentUrl && (
          <div className="aihub-notice">
            Ask the customer&apos;s Microsoft administrator to grant consent:{" "}
            <a href={consentUrl} target="_blank" rel="noreferrer" style={{ color: "inherit", textDecoration: "underline" }}>
              admin consent link
            </a>
          </div>
        )}
      </div>

      {configFor && (
        <div className="aihub-card">
          <h3>Configure {METHOD_LABELS[configFor]}</h3>
          {configFor === "entra" && (
            <div className="aihub-field">
              <label htmlFor="entra-mode">Mode</label>
              <select id="entra-mode" value={config.mode ?? "authorization_code"} onChange={(e) => setConfig({ ...config, mode: e.target.value })}>
                <option value="token_exchange">Token exchange with the existing Microsoft sign-in</option>
                <option value="authorization_code">Authorization code with PKCE</option>
              </select>
            </div>
          )}
          {configFor === "oidc" && (
            <div className="aihub-field">
              <label htmlFor="oidc-issuer">Issuer URL</label>
              <input id="oidc-issuer" type="url" value={config.issuer ?? ""} onChange={(e) => setConfig({ ...config, issuer: e.target.value })} placeholder="https://login.example.com" />
            </div>
          )}
          {configFor === "entra" && (
            <div className="aihub-field">
              <label htmlFor="entra-tenant">Tenant ID</label>
              <input id="entra-tenant" type="text" value={config.tenantId ?? ""} onChange={(e) => setConfig({ ...config, tenantId: e.target.value })} placeholder="organizations, or the customer tenant ID" />
            </div>
          )}
          <div className="aihub-grid">
            <div className="aihub-field">
              <label htmlFor="provider-client-id">Client ID</label>
              <input id="provider-client-id" type="text" value={config.clientId ?? ""} onChange={(e) => setConfig({ ...config, clientId: e.target.value })} />
            </div>
            <div className="aihub-field">
              <label htmlFor="provider-client-secret">Client secret</label>
              <input id="provider-client-secret" type="password" autoComplete="new-password" value={config.clientSecret ?? ""} onChange={(e) => setConfig({ ...config, clientSecret: e.target.value })} />
            </div>
          </div>
          {configFor === "google" && (
            <div className="aihub-field">
              <label htmlFor="google-hd">Google Workspace domain</label>
              <input id="google-hd" type="text" value={config.hostedDomain ?? ""} onChange={(e) => setConfig({ ...config, hostedDomain: e.target.value })} placeholder="example.com" />
            </div>
          )}
          <div className="aihub-actions">
            <button type="button" className="aihub-btn primary" onClick={() => void saveConfig()}>
              Save
            </button>
            <button type="button" className="aihub-btn ghost" onClick={() => setConfigFor(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="aihub-card">
        <h3>Who can join</h3>
        <div className="hint">People join by invitation, or from email domains verified with a DNS TXT record.</div>
        <LoadState loading={policy.loading && !policy.data} error={policy.error} />
        {policy.data && (
          <>
            <div className="aihub-grid">
              <label className={`aihub-option ${policy.data.mode === "invite_only" ? "selected" : ""}`}>
                <input type="radio" name="mode" checked={policy.data.mode === "invite_only"} onChange={() => void savePolicy({ mode: "invite_only" })} /> Invite only
              </label>
              <label className={`aihub-option ${policy.data.mode === "allowed_domains" ? "selected" : ""}`}>
                <input type="radio" name="mode" checked={policy.data.mode === "allowed_domains"} onChange={() => void savePolicy({ mode: "allowed_domains" })} /> Verified email domains
              </label>
            </div>
            <div className="aihub-field" style={{ marginTop: 16 }}>
              <label htmlFor="allowed-domains">Allowed domains</label>
              <input id="allowed-domains" type="text" value={domainInput} onChange={(e) => setDomainInput(e.target.value)} placeholder="acme.example.com, globex.example.com" />
              <div className="aihub-actions" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="aihub-btn outline small"
                  onClick={() =>
                    void savePolicy({
                      allowedDomains: domainInput
                        .split(",")
                        .map((d) => d.trim())
                        .filter(Boolean),
                    })
                  }
                >
                  Save domains
                </button>
              </div>
            </div>
            {policy.data.allowedDomains.map((domain) => (
              <div key={domain} className="aihub-view-row" style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                <div>
                  <b>{domain}</b>
                  {records[`_aihub-verification.${domain}`] && (
                    <div className="aihub-code">
                      TXT _aihub-verification.{domain} = {records[`_aihub-verification.${domain}`]}
                    </div>
                  )}
                </div>
                {policy.data!.verifiedDomains.includes(domain) ? (
                  <span className="aihub-badge status">Verified</span>
                ) : (
                  <button type="button" className="aihub-btn ghost small" onClick={() => void verifyDomain(domain)}>
                    Verify DNS
                  </button>
                )}
              </div>
            ))}
            <label className="aihub-check">
              <input type="checkbox" checked={policy.data.requireSso} onChange={(e) => void savePolicy({ requireSso: e.target.checked })} /> Require single sign-on
            </label>
            <label className="aihub-check">
              <input type="checkbox" checked={policy.data.requireMfa} onChange={(e) => void savePolicy({ requireMfa: e.target.checked })} /> Require multi-factor authentication
            </label>
            <label className="aihub-check">
              <input type="checkbox" checked={policy.data.ownerEmailRecovery} onChange={(e) => void savePolicy({ ownerEmailRecovery: e.target.checked })} /> Allow owners to recover access with an email code
            </label>
          </>
        )}
      </div>

      <div className="aihub-card">
        <h3>Role mapping</h3>
        <div className="hint">Map identity provider roles, groups and email domains to workspace roles. Mapped roles are combined at every sign-in.</div>
        <LoadState loading={mappings.loading && !mappings.data} error={mappings.error} />
        <div className="aihub-table-wrap">
          <table className="aihub-table">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Claim</th>
                <th>Value</th>
                <th>Role</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(mappings.data?.mappings ?? []).map((m) => (
                <tr key={m.id}>
                  <td>{m.provider}</td>
                  <td>{m.claim_type}</td>
                  <td>{m.claim_value}</td>
                  <td>{roles.data?.roles.find((r) => r.id === m.role_id)?.name ?? m.role_id}</td>
                  <td>
                    <button type="button" className="aihub-btn danger small" onClick={() => void removeMapping(m.id)}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="aihub-grid" style={{ marginTop: 14 }}>
          <div className="aihub-field">
            <label htmlFor="map-provider">Provider</label>
            <select id="map-provider" value={mapping.provider} onChange={(e) => setMapping({ ...mapping, provider: e.target.value })}>
              <option value="entra">Microsoft Entra ID</option>
              <option value="google">Google</option>
              <option value="oidc">OpenID Connect</option>
              <option value="email">Email</option>
            </select>
          </div>
          <div className="aihub-field">
            <label htmlFor="map-claim">Claim</label>
            <select id="map-claim" value={mapping.claimType} onChange={(e) => setMapping({ ...mapping, claimType: e.target.value })}>
              <option value="roles">App roles</option>
              <option value="groups">Groups</option>
              <option value="hd">Google domain</option>
              <option value="email_domain">Email domain</option>
            </select>
          </div>
          <div className="aihub-field">
            <label htmlFor="map-value">Value</label>
            <input id="map-value" type="text" value={mapping.claimValue} onChange={(e) => setMapping({ ...mapping, claimValue: e.target.value })} />
          </div>
          <div className="aihub-field">
            <label htmlFor="map-role">Role</label>
            <select id="map-role" value={mapping.roleId} onChange={(e) => setMapping({ ...mapping, roleId: e.target.value })}>
              <option value="">Choose a role</option>
              {(roles.data?.roles ?? []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button type="button" className="aihub-btn primary" disabled={!mapping.claimValue || !mapping.roleId} onClick={() => void addMapping()}>
          Add mapping
        </button>
      </div>
    </>
  );
}
