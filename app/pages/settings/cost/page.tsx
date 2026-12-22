"use client";

import PageShell from "@/app/components/workspace/page-shell";
import Usage from "@/app/components/workspace/usage";

export default function CostPage() {
  return (
    <PageShell title="Cost" tabs>
      <Usage cost />
    </PageShell>
  );
}
