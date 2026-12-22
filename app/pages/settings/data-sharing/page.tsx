"use client";

import PageShell from "@/app/components/workspace/page-shell";
import DataSharing from "@/app/components/workspace/data-sharing";

export default function DataSharingPage() {
  return (
    <PageShell title="Data sharing" tabs>
      <DataSharing />
    </PageShell>
  );
}
