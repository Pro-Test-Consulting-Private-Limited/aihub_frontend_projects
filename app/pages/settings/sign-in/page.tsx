"use client";

import PageShell from "@/app/components/workspace/page-shell";
import SignInSettings from "@/app/components/workspace/sign-in";

export default function SignInPage() {
  return (
    <PageShell title="Sign-in methods and role mapping" tabs>
      <SignInSettings />
    </PageShell>
  );
}
