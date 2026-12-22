"use client";

import ControlShell from "@/app/components/control/control-shell";
import { Demo } from "@/app/components/control/sections";

export default function ControlDemoPage() {
  return (
    <ControlShell title="Demo workspace" subtitle="Digital Wallet sample project, nightly reset and white-label preview">
      {() => <Demo />}
    </ControlShell>
  );
}
