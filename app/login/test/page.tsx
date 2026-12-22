"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import AuthFrame from "@/app/components/workspace/auth-frame";
import { platformRequest } from "@/app/lib/platform-session";

function TestSignIn() {
  const params = useSearchParams();
  const testId = params.get("test") || "";
  const method = params.get("method") || "email_code";
  const [testSession] = useState(() => `window-${Math.random().toString(36).slice(2)}-${Date.now()}`);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [sent, setSent] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (method === "password") {
        await platformRequest("/auth/method-test/password", { auth: false, body: { testId, testSession, email, password, totp: totp || undefined } });
        setDone(true);
      } else if (!sent) {
        await platformRequest("/auth/method-test/email-code/request", { auth: false, body: { testId, email } });
        setSent(true);
      } else {
        await platformRequest("/auth/method-test/email-code/verify", { auth: false, body: { testId, testSession, email, code } });
        setDone(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Test sign-in failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-form">
      <form className="form-container" onSubmit={submit}>
        <div className="welcome-back">Test sign-in</div>
        {done ? (
          <div className="login-message">The test sign-in passed. You can close this window and return to the sign-in settings.</div>
        ) : (
          <>
            <div className="login-message">
              {method === "password" ? "Sign in with email and password to test this method." : "Sign in with an email code to test this method."}
            </div>
            <div className="input-wrapper">
              <div className="label">Email</div>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={sent} />
            </div>
            {method === "password" && (
              <>
                <div className="input-wrapper">
                  <div className="label">Password</div>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <div className="input-wrapper">
                  <div className="label">Authenticator code (if enabled)</div>
                  <input type="text" inputMode="numeric" value={totp} onChange={(e) => setTotp(e.target.value)} />
                </div>
              </>
            )}
            {method !== "password" && sent && (
              <div className="input-wrapper">
                <div className="label">One-time code</div>
                <input type="text" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} />
              </div>
            )}
            {error && <div className="aihub-error">{error}</div>}
            <button type="submit" className={`form-submit ${!email || busy || !testId ? "opacity-[0.5]" : ""}`} disabled={!email || busy || !testId}>
              {method === "password" || sent ? "Complete test sign-in" : "Email me a code"}
            </button>
          </>
        )}
      </form>
    </div>
  );
}

export default function TestSignInPage() {
  return (
    <AuthFrame>
      <Suspense fallback={null}>
        <TestSignIn />
      </Suspense>
    </AuthFrame>
  );
}
