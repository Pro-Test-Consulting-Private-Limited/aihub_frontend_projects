"use client";

import PageShell from "@/app/components/workspace/page-shell";
import Roles from "@/app/components/workspace/roles";

export default function RolesPage() {
  return (
    <PageShell title="Roles" tabs>
      <Roles />
    </PageShell>
  );
}
