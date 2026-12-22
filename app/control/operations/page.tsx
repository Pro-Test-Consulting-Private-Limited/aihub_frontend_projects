"use client";

import ControlShell from "@/app/components/control/control-shell";
import { Operations } from "@/app/components/control/operations";

export default function ControlOperationsPage() {
  return (
    <ControlShell title="Operations" subtitle="Status, infrastructure logs and capacity">
      {(me) => <Operations roles={me.roles} />}
    </ControlShell>
  );
}
