"use client";

import ControlShell from "@/app/components/control/control-shell";
import { Operations } from "@/app/components/control/sections";

export default function ControlOperationsPage() {
  return (
    <ControlShell title="Operations" subtitle="Installations and scrubbed infrastructure logs">
      {() => <Operations />}
    </ControlShell>
  );
}
