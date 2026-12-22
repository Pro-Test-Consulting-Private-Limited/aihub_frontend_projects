"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import AuthGuard from "@/app/lib/authguard";
import Breadcrumbs from "@/app/components/breadcrumbs";
import WorkspaceStyles from "./styles";

import { SETTINGS_TABS } from "./settings-tabs";

export { SETTINGS_TABS };

export default function PageShell({
  title,
  subtitle,
  crumbs,
  tabs = false,
  actions,
  children,
  guarded = true,
}: {
  title: string;
  subtitle?: string;
  crumbs?: { label: string; href: string; active?: boolean }[];
  tabs?: boolean;
  actions?: React.ReactNode;
  children: React.ReactNode;
  guarded?: boolean;
}) {
  const pathname = usePathname();
  const breadcrumbs = crumbs ?? [
    { label: "Home", href: "/home", active: false },
    { label: "Settings", href: "/settings", active: false },
    { label: title, href: pathname || "/settings", active: true },
  ];
  const body = (
    <div className="p-6 pb-[4.5rem] h-full overflow-y-auto">
      <Breadcrumbs breadcrumbs={breadcrumbs} />
      <WorkspaceStyles />
      <div className="aihub-root">
        <div className="aihub-main">
          <div className="aihub-topbar">
            <div>
              <h1 className="aihub-pagetitle">{title}</h1>
              {subtitle && <div className="aihub-subtitle">{subtitle}</div>}
            </div>
            {actions && <div className="aihub-actions">{actions}</div>}
          </div>
          {tabs && (
            <nav className="aihub-tabs" aria-label="Settings sections">
              {SETTINGS_TABS.map((tab) => (
                <Link key={tab.href} href={tab.href} className={`aihub-tab ${pathname === tab.href ? "active" : ""}`}>
                  {tab.label}
                </Link>
              ))}
            </nav>
          )}
          {children}
        </div>
      </div>
    </div>
  );
  return guarded ? <AuthGuard>{body}</AuthGuard> : body;
}
