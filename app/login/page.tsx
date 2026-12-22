"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useMsal } from "@azure/msal-react";
import MicrosoftIcon from "../../public/icons/microsoft.png";
import { loginRequest } from "../lib/msal";
import AuthFrame from "../components/workspace/auth-frame";
import { useBranding } from "../lib/branding";
import { exchangeEntraToken, platformRequest, storePlatformLogin, type PlatformLogin } from "../lib/platform-session";

type Method = { type: "email_code" | "entra" | "google" | "oidc" | "password" | string; mode?: string };

const PROVIDER_LABELS: Record<string, string> = {
  entra: "Sign in with Microsoft",
  google: "Sign in with Google",
  oidc: "Sign in with single sign-on",
};

function LoginForm() {
  const branding = useBranding();
  const router = useRouter();
  const params = useSearchParams();
  const { instance, accounts } = useMsal();
  const next = params.get("next") || "/home";
  const [methods, setMethods] = useState<Method[] | null>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    platformRequest<{ methods: Method[] }>("/auth/methods", { auth: false })
      .then((res) => setMethods(res.methods ?? []))
      .catch(() => setMethods([{ type: "entra", mode: "token_exchange" }]));
  }, []);

  // Returning from Microsoft sign-in in token exchange mode: exchange the ID token for a platform session.
  useEffect(() => {
    const account = accounts[0];
    if (!account || !methods?.some((m) => m.type === "entra" && m.mode !== "authorization_code")) return;
    instance
      .acquireTokenSilent({ ...loginRequest, account })
      .then((result) => (result.idToken ? exchangeEntraToken(result.idToken) : null))
      .then((token) => {
        if (token) router.replace(next);
      })
      .catch(() => undefined);
  }, [accounts, instance, methods, next, router]);

  const finish = (login: PlatformLogin) => {
    storePlatformLogin(login);
    router.replace(next.startsWith("/") ? next : "/home");
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  };

  const [usePassword, setUsePassword] = useState(true);
  const has = (type: string) => {
    if (type === "password") return usePassword && Boolean(methods?.some((m) => m.type === "password"));
    if (type === "email_code") return (!usePassword || !methods?.some((m) => m.type === "password")) && Boolean(methods?.some((m) => m.type === "email_code"));
    return Boolean(methods?.some((m) => m.type === type));
  };
  const entra = methods?.find((m) => m.type === "entra");

  return (
    <div className="auth-form">
      <div className="form-container">
        <div className="welcome-back">Welcome Back &#128075;</div>
        <div className="login-message">{branding.loginText || `Sign in to ${branding.productName}`}</div>

        {methods === null && <div className="login-message">Loading sign-in options...</div>}

        {methods
          ?.filter((m) => ["entra", "google", "oidc"].includes(m.type))
          .map((m) => (
            <button
              key={m.type}
              type="button"
              disabled={busy}
              className={`google ${busy ? "opacity-[0.5]" : ""}`}
              onClick={() =>
                run(async () => {
                  if (m.type === "entra" && entra?.mode !== "authorization_code") {
                    await instance.loginRedirect({ ...loginRequest, redirectStartPage: `/login?next=${encodeURIComponent(next)}` });
                    return;
                  }
                  window.location.assign(new URL(`/platform/auth/${m.type}/start?redirect=${encodeURIComponent(next)}`, window.location.origin).toString());
                })
              }
            >
              {m.type === "entra" && <Image src={MicrosoftIcon} alt="" width={17} height={17} className="h-[17px] w-auto" />}
              {PROVIDER_LABELS[m.type]}
            </button>
          ))}

        {(has("email_code") || has("password")) && has("entra") && (
          <div className="divider">
            <div className="line" />
            or
            <div className="line" />
          </div>
        )}

        {(has("email_code") || has("password")) && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                if (has("password")) {
                  finish(await platformRequest<PlatformLogin>("/auth/password/login", { auth: false, body: { email, password, totp: totp || undefined } }));
                  return;
                }
                if (!codeSent) {
                  await platformRequest("/auth/email-code/request", { auth: false, body: { email } });
                  setCodeSent(true);
                  return;
                }
                finish(await platformRequest<PlatformLogin>("/auth/email-code/verify", { auth: false, body: { email, code } }));
              });
            }}
          >
            <div className="input-wrapper">
              <div className="label">Email</div>
              <input type="email" autoComplete="email" placeholder="Enter your email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={codeSent} />
            </div>
            {has("password") ? (
              <>
                <div className="input-wrapper">
                  <div className="label">Password</div>
                  <input type="password" autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <div className="input-wrapper">
                  <div className="label">Authenticator code (if enabled)</div>
                  <input type="text" inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" value={totp} onChange={(e) => setTotp(e.target.value)} />
                </div>
              </>
            ) : (
              codeSent && (
                <div className="input-wrapper">
                  <div className="label">One-time code</div>
                  <input type="text" inputMode="numeric" autoComplete="one-time-code" placeholder="Code from your email" value={code} onChange={(e) => setCode(e.target.value)} />
                </div>
              )
            )}
            {error && <div className="aihub-error">{error}</div>}
            <button type="submit" className={`form-submit ${!email || busy ? "opacity-[0.5]" : ""}`} disabled={!email || busy}>
              {has("password") ? "Login" : codeSent ? "Verify code" : "Email me a code"}
            </button>
            {codeSent && (
              <button type="button" className="forgot-password cursor-pointer" style={{ background: "none", border: "none" }} onClick={() => setCodeSent(false)}>
                Use a different email
              </button>
            )}
            {methods?.some((m) => m.type === "password") && methods?.some((m) => m.type === "email_code") && (
              <button
                type="button"
                className="forgot-password cursor-pointer"
                style={{ background: "none", border: "none" }}
                onClick={() => setUsePassword((v) => !v)}
              >
                {usePassword ? "Sign in with an email code" : "Sign in with a password"}
              </button>
            )}
          </form>
        )}
        {error && !has("email_code") && !has("password") && <div className="aihub-error">{error}</div>}
        {methods?.length === 0 && <div className="login-message">No sign-in method is available. Contact your workspace owner.</div>}
        {branding.supportLink && (
          <div className="login-message" style={{ marginTop: 20 }}>
            <a href={branding.supportLink} style={{ color: "#A05DFF" }}>
              Need help?
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <AuthFrame>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthFrame>
  );
}
