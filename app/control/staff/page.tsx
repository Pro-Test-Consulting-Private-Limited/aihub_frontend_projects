"use client";

import ControlShell from "@/app/components/control/control-shell";
import { Staff } from "@/app/components/control/sections";

export default function ControlStaffPage() {
  return (
    <ControlShell title="Staff" subtitle="Staff accounts and roles">
      {() => <Staff />}
    </ControlShell>
  );
}
