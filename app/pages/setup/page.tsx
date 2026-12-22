"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PageShell from "@/app/components/workspace/page-shell";
import SignInSettings from "@/app/components/workspace/sign-in";
import BrandingSettings from "@/app/components/workspace/branding";
import Members from "@/app/components/workspace/members";
import DataSharing from "@/app/components/workspace/data-sharing";
import { runAction, usePlatformData, type WorkspaceInfo } from "@/app/components/workspace/data";
import { platformRequest } from "@/app/lib/platform-session";

import { SETUP_STEPS } from "@/app/content/setup-steps";

export default function SetupPage() {
  const router = useRouter();
  const setup = usePlatformData<{ status: string; name: string; steps: string[] }>("/api/workspace/setup");
  const info = usePlatformData<WorkspaceInfo>("/api/workspace");
  const onboarding = usePlatformData<{ state: { setup_step?: string | null } }>("/api/workspace/onboarding");
  const [chosenStep, setStep] = useState<number | null>(null);
  const savedIndex = SETUP_STEPS.findIndex((s) => s.key === onboarding.data?.state?.setup_step);
  const step = chosenStep ?? Math.max(0, savedIndex);

  const go = (next: number) => {
    const clamped = Math.max(0, Math.min(SETUP_STEPS.length - 1, next));
    setStep(clamped);
    void platformRequest("/api/workspace/onboarding", { method: "PUT", body: { setupStep: SETUP_STEPS[clamped].key } }).catch(() => undefined);
  };

  const finish = () =>
    runAction(async () => {
      await platformRequest("/api/workspace/onboarding", { method: "PUT", body: { setupStep: "done" } });
      router.push("/home");
    });

  const current = SETUP_STEPS[step].key;

  return (
    <PageShell
      title={`Set up ${setup.data?.name ?? "your workspace"}`}
      subtitle="Complete these steps to get your workspace ready."
      crumbs={[{ label: "Setup", href: "/setup", active: true }]}
    >
      <div className="aihub-stepper">
        {SETUP_STEPS.map((s, i) => (
          <div key={s.key} style={{ display: "flex", alignItems: "center" }}>
            <div className={`aihub-step ${i < step ? "done" : i === step ? "current" : ""}`} onClick={() => go(i)} style={{ cursor: "pointer" }}>
              <div className="circle">{i < step ? "\u2713" : i + 1}</div>
              <div className="label">{s.label}</div>
            </div>
            {i < SETUP_STEPS.length - 1 && <div className={`aihub-connector ${i < step ? "done" : ""}`} />}
          </div>
        ))}
      </div>

      {current === "verify_email" && (
        <div className="aihub-card">
          <h3>Verify your email</h3>
          <div className="hint">
            {info.data?.me.email
              ? `You signed in as ${info.data.me.email}. Your email was verified when you accepted the invitation.`
              : "Your email is verified when you accept the invitation with the one-time code."}
          </div>
          <span className="aihub-badge status">Verified</span>
        </div>
      )}
      {(current === "sign_in_methods" || current === "who_can_join") && <SignInSettings />}
      {current === "branding" && <BrandingSettings compact />}
      {current === "invite" && <Members meId={info.data?.me.id} />}
      {current === "first_project" && (
        <div className="aihub-card">
          <h3>Create your first project</h3>
          <div className="hint">Each project belongs to one domain and holds its canvases, recordings and test cases.</div>
          <Link href="/projects" className="aihub-btn primary">
            Open Projects
          </Link>
        </div>
      )}
      {current === "data_sharing" && <DataSharing compact />}

      <div className="aihub-footer-nav" style={{ display: "flex", justifyContent: "space-between", marginTop: 10 }}>
        <button type="button" className="aihub-btn ghost" disabled={step === 0} onClick={() => go(step - 1)}>
          Back
        </button>
        {step < SETUP_STEPS.length - 1 ? (
          <button type="button" className="aihub-btn primary" onClick={() => go(step + 1)}>
            Next
          </button>
        ) : (
          <button type="button" className="aihub-btn primary" onClick={() => void finish()}>
            Finish setup
          </button>
        )}
      </div>
    </PageShell>
  );
}
