"use client";

import PageShell from "@/app/components/workspace/page-shell";
import FeatureSettings from "@/app/components/workspace/feature-settings";

export default function FeatureSettingsPage() {
  return (
    <PageShell title="Features" tabs>
      <FeatureSettings />
    </PageShell>
  );
}
