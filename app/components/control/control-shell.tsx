"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import WorkspaceStyles from "@/app/components/workspace/styles";
import { CONTROL_TABS, ControlRequestError, controlRequest } from "./control-api";

export type StaffMe = { id: string; email: string; name: string | null; roles: string[] };

type LoginStep =
  | { step: "password" }
  | { step: "mfa"; challenge: string }
  | { step: "mfa_setup"; challenge: string; secret: string; otpauthUri: string };

export function StaffLogin({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<LoginStep>({ step: "password" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setStep(await controlRequest<LoginStep>("/control/auth/login", { method: "POST", body: { email, password } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    if (step.step === "password") return;
    setBusy(true);
    setError(null);
    try {
      await controlRequest(step.step === "mfa_setup" ? "/control/auth/mfa/setup" : "/control/auth/mfa", {
        method: "POST",
        body: { challenge: step.challenge, code },
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The code is incorrect");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <WorkspaceStyles />
      <div className="aihub-root w-full max-w-[420px]">
        <div className="aihub-card">
          <h1 className="aihub-pagetitle mb-1">Pro-Test control panel</h1>
          <div className="aihub-subtitle mb-5">Staff sign-in with multi-factor authentication</div>
          {step.step === "password" ? (
            <form onSubmit={submitPassword}>
              <div className="aihub-field">
                <label htmlFor="staff-email">Email</label>
                <input id="staff-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="aihub-field">
                <label htmlFor="staff-password">Password</label>
                <input id="staff-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              {error && <div className="aihub-error">{error}</div>}
              <button className="aihub-btn primary" type="submit" disabled={busy}>Continue</button>
            </form>
          ) : (
            <form onSubmit={submitCode}>
              {step.step === "mfa_setup" && (
                <div className="aihub-notice">
                  Add this account to your authenticator app, then enter the code it shows.
                  <div className="aihub-code mt-2">{step.secret}</div>
                  <a className="underline" href={step.otpauthUri}>Open in authenticator app</a>
                </div>
              )}
              <div className="aihub-field">
                <label htmlFor="staff-code">Authentication code</label>
                <input id="staff-code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} required />
              </div>
              {error && <div className="aihub-error">{error}</div>}
              <button className="aihub-btn primary" type="submit" disabled={busy}>Sign in</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ControlShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: (me: StaffMe) => React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<StaffMe | null>(null);
  const [checked, setChecked] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await controlRequest<{ user: StaffMe }>("/control/auth/me");
      setMe(res.user);
    } catch (err) {
      if (!(err instanceof ControlRequestError)) console.error(err);
      setMe(null);
    } finally {
      setChecked(true);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function signOut() {
    await controlRequest("/control/auth/logout", { method: "POST" }).catch(() => undefined);
    setMe(null);
    router.refresh();
  }

  if (!checked) return <div className="p-6">Loading...</div>;
  if (!me) return <StaffLogin onDone={() => void load()} />;

  return (
    <div className="p-6 pb-[4.5rem] h-full overflow-y-auto">
      <WorkspaceStyles />
      <div className="aihub-root">
        <div className="aihub-main" style={{ maxWidth: 1240 }}>
          <div className="aihub-crumb">
            <b>Pro-Test control panel</b> / {title}
          </div>
          <div className="aihub-topbar">
            <div>
              <h1 className="aihub-pagetitle">{title}</h1>
              {subtitle && <div className="aihub-subtitle">{subtitle}</div>}
            </div>
            <div className="aihub-actions">
              {actions}
              <span className="aihub-helper">
                {me.email} ({me.roles.join(", ").replace(/_/g, " ")})
              </span>
              <button className="aihub-btn ghost small" type="button" onClick={() => void signOut()}>
                Sign out
              </button>
            </div>
          </div>
          <nav className="aihub-tabs" aria-label="Control panel sections">
            {CONTROL_TABS.filter((tab) => tab.href !== "/control/staff" || me.roles.includes("super_admin")).map((tab) => (
              <Link key={tab.href} href={tab.href} className={`aihub-tab ${pathname === tab.href ? "active" : ""}`}>
                {tab.label}
              </Link>
            ))}
          </nav>
          {children(me)}
        </div>
      </div>
    </div>
  );
}
