"use client";

import PageShell from "@/app/components/workspace/page-shell";
import Models from "@/app/components/workspace/models";

export default function ModelsPage() {
  return (
    <PageShell title="Models" tabs>
      <Models />
    </PageShell>
  );
}
