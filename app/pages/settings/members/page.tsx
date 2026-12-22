"use client";

import PageShell from "@/app/components/workspace/page-shell";
import Members from "@/app/components/workspace/members";
import { usePlatformData, type WorkspaceInfo } from "@/app/components/workspace/data";

export default function MembersPage() {
  const info = usePlatformData<WorkspaceInfo>("/api/workspace");
  return (
    <PageShell title="Members" subtitle={info.data ? `Members of ${info.data.name}` : undefined} tabs>
      <Members meId={info.data?.me.id} />
    </PageShell>
  );
}
