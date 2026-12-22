"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AuthFrame from "@/app/components/workspace/auth-frame";
import { useBranding, type Branding } from "@/app/lib/branding";
import { platformRequest, storePlatformLogin, type PlatformLogin } from "@/app/lib/platform-session";

type InviteInfo = {
  workspaceName: string;
  email: string;
  roleName: string | null;
  status: string;
  branding?: Partial<Branding>;
};

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const router = useRouter();
  const branding = useBranding();
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const path = `/auth/invitations/${encodeURIComponent(token)}`;

  useEffect(() => {
    platformRequest<InviteInfo>(path, { auth: false })
      .then(setInfo)
      .catch((err) => setLoadError(err instanceof Error ? err.message : "Invitation not found"));
  }, [path]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame>
      <div className="auth-form">
        <div className="form-container">
          <div className="welcome-back">You&apos;re invited</div>
          {loadError && <div className="aihub-error">{loadError}</div>}
          {info && info.status !== "valid" && (
            <div className="login-message">This invitation is {info.status}. Ask a workspace administrator to send a new one.</div>
          )}
          {info && info.status === "valid" && (
            <>
              <div className="login-message">
                Join {info.workspaceName} on {info.branding?.productName || branding.productName}
                {info.roleName ? ` as ${info.roleName}` : ""}. The invitation was sent to {info.email}.
              </div>
              {!sent ? (
                <button
                  type="button"
                  className="form-submit"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await platformRequest(`${path}/code`, { auth: false, body: {} });
                      setSent(true);
                    })
                  }
                >
                  Verify email to accept
                </button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(async () => {
                      const login = await platformRequest<PlatformLogin>(`${path}/accept`, { auth: false, body: { code } });
                      storePlatformLogin(login);
                      router.replace(info.roleName === "Owner" ? "/setup" : "/home");
                    });
                  }}
                >
                  <div className="input-wrapper">
                    <div className="label">One-time code sent to {info.email}</div>
                    <input type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit code" />
                  </div>
                  <button type="submit" className={`form-submit ${code.length < 6 || busy ? "opacity-[0.5]" : ""}`} disabled={code.length < 6 || busy}>
                    Accept invitation
                  </button>
                </form>
              )}
            </>
          )}
          {error && <div className="aihub-error">{error}</div>}
        </div>
      </div>
    </AuthFrame>
  );
}
