"use client";

import { useState } from "react";
import { formatDate, LoadState, usePlatformData } from "./data";

type Entry = { id: string; actor_type: string; actor_id: string | null; action: string; target: string | null; details: unknown; created_at: string };

export default function AuditLog() {
  const audit = usePlatformData<{ entries: Entry[] }>("/api/workspace/audit");
  const [filter, setFilter] = useState("");
  const entries = (audit.data?.entries ?? []).filter((e) => !filter || `${e.action} ${e.actor_id ?? ""} ${e.target ?? ""}`.toLowerCase().includes(filter.toLowerCase()));
  return (
    <div className="aihub-card">
      <div className="aihub-topbar">
        <h3>Audit log</h3>
        <input type="search" aria-label="Filter audit log" style={{ width: 260 }} placeholder="Filter by action or user" value={filter} onChange={(e) => setFilter(e.target.value)} />
      </div>
      <LoadState loading={audit.loading && !audit.data} error={audit.error} />
      <div className="aihub-table-wrap">
        <table className="aihub-table">
          <thead>
            <tr>
              <th>When</th>
              <th>Action</th>
              <th>Actor</th>
              <th>Target</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id}>
                <td>{formatDate(e.created_at)}</td>
                <td>{e.action}</td>
                <td>
                  {e.actor_type}
                  {e.actor_id ? ` ${e.actor_id.slice(0, 8)}` : ""}
                </td>
                <td>{e.target ?? "-"}</td>
                <td>{e.details && Object.keys(e.details as object).length ? <code className="aihub-code">{JSON.stringify(e.details)}</code> : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {audit.data && entries.length === 0 && <div className="aihub-empty">No audit entries.</div>}
    </div>
  );
}
