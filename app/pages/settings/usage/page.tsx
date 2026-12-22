"use client";

import PageShell from "@/app/components/workspace/page-shell";
import Usage from "@/app/components/workspace/usage";

export default function UsagePage() {
  return (
    <PageShell title="Usage" tabs>
      <Usage />
    </PageShell>
  );
}
