"use client";

import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import PageShell from "@/app/components/workspace/page-shell";
import { formatDate, runAction, usePlatformData, type WorkspaceInfo } from "@/app/components/workspace/data";
import { HELP_ARTICLES, searchArticles } from "@/app/content/help/articles";
import { useBranding } from "@/app/lib/branding";
import { platformRequest } from "@/app/lib/platform-session";

type Release = { kind: string; name: string; version: string; notes: string | null; channel: string; published_at: string };

const SHORTCUTS = [
  ["?", "Open help"],
  ["Esc", "Close a dialog or the guided tour"],
  ["Tab", "Move to the next control"],
  ["Enter", "Activate the focused control"],
];

const TRIAL_FEATURES = ["security", "sit", "figma", "api_agent"];

export default function HelpPage() {
  const branding = useBranding();
  const info = usePlatformData<WorkspaceInfo>("/api/workspace");
  const releases = usePlatformData<{ releases: Release[]; version: string }>("/api/workspace/releases");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(HELP_ARTICLES[0].slug);
  const [trialFeature, setTrialFeature] = useState("");
  const [trialMessage, setTrialMessage] = useState("");

  const results = useMemo(() => searchArticles(HELP_ARTICLES, query), [query]);
  const article = HELP_ARTICLES.find((a) => a.slug === selected) ?? results[0];
  const unlicensed = TRIAL_FEATURES.filter((f) => info.data && info.data.entitlements.length > 0 && !info.data.entitlements.includes(f));

  const requestTrial = () =>
    runAction(async () => {
      await platformRequest("/api/workspace/trial-requests", { body: { feature: trialFeature, message: trialMessage || undefined } });
      setTrialMessage("");
    }, "Trial request sent");

  return (
    <PageShell title="Help" subtitle={`Help for ${branding.productName}`} crumbs={[{ label: "Home", href: "/home" }, { label: "Help", href: "/help", active: true }]}>
      <div className="aihub-card">
        <input type="search" aria-label="Search help" placeholder="Search help articles" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(200px, 280px) 1fr", gap: 20 }}>
        <div className="aihub-card" style={{ alignSelf: "start" }}>
          <h3>Articles</h3>
          {results.length === 0 && <div className="aihub-empty">No articles match your search.</div>}
          {results.map((a) => (
            <button
              key={a.slug}
              type="button"
              onClick={() => setSelected(a.slug)}
              className="aihub-list-row"
              style={{
                display: "block",
                width: "100%",
                textAlign: "left",
                background: "none",
                border: "none",
                borderBottom: "1px solid var(--line)",
                padding: "10px 4px",
                cursor: "pointer",
                color: a.slug === article?.slug ? "var(--purple)" : "inherit",
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 13 }}>{a.title}</div>
              <div className="aihub-helper">{a.summary}</div>
            </button>
          ))}
        </div>
        <div className="aihub-card">
          {article && (
            <div style={{ fontSize: 13, lineHeight: 1.6 }} className="aihub-markdown">
              <ReactMarkdown>{article.body}</ReactMarkdown>
            </div>
          )}
        </div>
      </div>

      <div className="aihub-grid">
        <div className="aihub-card">
          <h3>Keyboard shortcuts</h3>
          <table className="aihub-table">
            <tbody>
              {SHORTCUTS.map(([key, action]) => (
                <tr key={key}>
                  <td>
                    <kbd className="aihub-code" style={{ padding: "2px 8px" }}>
                      {key}
                    </kbd>
                  </td>
                  <td>{action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="aihub-card">
          <h3>What&apos;s new</h3>
          {releases.data && releases.data.releases.length === 0 && <div className="aihub-empty">No release notes yet.</div>}
          {(releases.data?.releases ?? []).map((r, i) => (
            <div key={i} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>
                {r.name} {r.version} <span className="aihub-badge muted">{r.kind}</span>
              </div>
              <div className="aihub-helper">{formatDate(r.published_at)}</div>
              {r.notes && <div style={{ fontSize: 12.5, marginTop: 4 }}>{r.notes}</div>}
            </div>
          ))}
        </div>
        <div className="aihub-card">
          <h3>About</h3>
          <div className="aihub-view-row" style={{ display: "flex", padding: "6px 0" }}>
            <div style={{ width: 140, color: "var(--gray)" }}>Product</div>
            <div>{branding.productName}</div>
          </div>
          <div className="aihub-view-row" style={{ display: "flex", padding: "6px 0" }}>
            <div style={{ width: 140, color: "var(--gray)" }}>Workspace</div>
            <div>{info.data?.name ?? "-"}</div>
          </div>
          <div className="aihub-view-row" style={{ display: "flex", padding: "6px 0" }}>
            <div style={{ width: 140, color: "var(--gray)" }}>Version</div>
            <div>{releases.data?.version ?? "-"}</div>
          </div>
          <h3 style={{ marginTop: 14 }}>Contact</h3>
          {branding.supportLink ? (
            <a href={branding.supportLink} className="aihub-btn outline" target="_blank" rel="noreferrer">
              Contact support
            </a>
          ) : (
            <div className="aihub-empty">Contact your workspace administrator for support.</div>
          )}
        </div>
        {unlicensed.length > 0 && (
          <div className="aihub-card">
            <h3>Request a trial</h3>
            <div className="hint">These features are not included in your license.</div>
            <div className="aihub-field">
              <label htmlFor="trial-feature">Feature</label>
              <select id="trial-feature" value={trialFeature} onChange={(e) => setTrialFeature(e.target.value)}>
                <option value="">Choose a feature</option>
                {unlicensed.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div className="aihub-field">
              <label htmlFor="trial-message">Message</label>
              <textarea id="trial-message" rows={3} value={trialMessage} onChange={(e) => setTrialMessage(e.target.value)} />
            </div>
            <button type="button" className="aihub-btn primary" disabled={!trialFeature} onClick={() => void requestTrial()}>
              Request a trial
            </button>
          </div>
        )}
      </div>
    </PageShell>
  );
}
