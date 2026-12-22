"use client";

import PageShell from "@/app/components/workspace/page-shell";
import BrandingSettings from "@/app/components/workspace/branding";

export default function BrandingPage() {
  return (
    <PageShell title="Branding" tabs>
      <BrandingSettings />
    </PageShell>
  );
}
