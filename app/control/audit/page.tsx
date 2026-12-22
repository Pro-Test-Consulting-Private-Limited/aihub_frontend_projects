"use client";

import ControlShell from "@/app/components/control/control-shell";
import { Audit } from "@/app/components/control/sections";

export default function ControlAuditPage() {
  return (
    <ControlShell title="Audit log" subtitle="Staff and system actions">
      {() => <Audit />}
    </ControlShell>
  );
}
