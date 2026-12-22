"use client";

import ControlShell from "@/app/components/control/control-shell";
import { Releases } from "@/app/components/control/sections";

export default function ControlReleasesPage() {
  return (
    <ControlShell title="Releases and rollouts" subtitle="Platform versions, agent versions, feature flags and rollout rings">
      {() => <Releases />}
    </ControlShell>
  );
}
