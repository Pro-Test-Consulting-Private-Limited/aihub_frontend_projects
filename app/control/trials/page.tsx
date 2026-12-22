"use client";

import ControlShell from "@/app/components/control/control-shell";
import { Trials } from "@/app/components/control/sections";

export default function ControlTrialsPage() {
  return (
    <ControlShell title="Trials" subtitle="Time-boxed trial workspaces">
      {() => <Trials />}
    </ControlShell>
  );
}
