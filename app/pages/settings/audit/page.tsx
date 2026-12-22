"use client";

import PageShell from "@/app/components/workspace/page-shell";
import AuditLog from "@/app/components/workspace/audit";

export default function AuditPage() {
  return (
    <PageShell title="Audit log" tabs>
      <AuditLog />
    </PageShell>
  );
}
