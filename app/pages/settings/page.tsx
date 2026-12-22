"use client";

import Link from "next/link";
import PageShell from "@/app/components/workspace/page-shell";
import { SETTINGS_TABS } from "@/app/components/workspace/settings-tabs";

const DESCRIPTIONS: Record<string, string> = {
  "/settings/members": "Invite colleagues, change roles and archive members.",
  "/settings/roles": "Built-in and custom roles, with a preview of what each role can do.",
  "/settings/sign-in": "Sign-in methods, who can join and role mapping.",
  "/settings/branding": "Product name, logos, colors, login text and support link.",
  "/settings/data-sharing": "Choose what this workspace shares with Pro-Test.",
  "/settings/models": "Model endpoints, provider keys, fitment checks and bindings.",
  "/settings/usage": "Model tokens and recording minutes.",
  "/settings/reports": "Activity reports and exports.",
  "/settings/cost": "Estimated cost of customer models.",
  "/settings/audit": "Changes made in this workspace.",
};

export default function Settings() {
  return (
    <PageShell title="Settings" subtitle="Workspace administration" crumbs={[{ label: "Home", href: "/home" }, { label: "Settings", href: "/settings", active: true }]}>
      <div className="aihub-grid">
        {SETTINGS_TABS.map((tab) => (
          <Link key={tab.href} href={tab.href} className="aihub-card" style={{ textDecoration: "none", color: "inherit" }}>
            <h3>{tab.label}</h3>
            <div className="hint" style={{ marginBottom: 0 }}>
              {DESCRIPTIONS[tab.href]}
            </div>
          </Link>
        ))}
        <Link href="/help" className="aihub-card" style={{ textDecoration: "none", color: "inherit" }}>
          <h3>Help</h3>
          <div className="hint" style={{ marginBottom: 0 }}>
            Help articles, keyboard shortcuts and what&apos;s new.
          </div>
        </Link>
      </div>
    </PageShell>
  );
}
