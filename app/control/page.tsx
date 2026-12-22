"use client";

// The control panel lives outside the workspace layout, so workspace navigation is not shown here.

import ControlShell from "@/app/components/control/control-shell";
import Customers from "@/app/components/control/customers";

export default function ControlCustomersPage() {
  return (
    <ControlShell title="Customers" subtitle="Workspaces, licenses and lifecycle">
      {() => <Customers />}
    </ControlShell>
  );
}
