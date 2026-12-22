"use client";

import PageShell from "@/app/components/workspace/page-shell";
import Reports from "@/app/components/workspace/reports";

export default function ReportsPage() {
  return (
    <PageShell title="Reports" tabs>
      <Reports />
    </PageShell>
  );
}
