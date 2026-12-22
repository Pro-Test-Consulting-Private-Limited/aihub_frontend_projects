"use client";

import { LoadState, usePlatformData } from "./data";

type Reports = { period: string; rows: { feature: string; kind: string; quantity: string | number; unit: string }[]; canExport: boolean };

export function reportsCsv(rows: Reports["rows"]): string {
  const escape = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [["Feature", "Kind", "Quantity", "Unit"], ...rows.map((r) => [r.feature, r.kind, r.quantity, r.unit])].map((line) => line.map(escape).join(",")).join("\n");
}

export default function Reports() {
  const reports = usePlatformData<Reports>("/api/workspace/reports");
  const data = reports.data;
  const download = () => {
    if (!data) return;
    const blob = new Blob([reportsCsv(data.rows)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "workspace-report-30d.csv";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="aihub-card">
      <div className="aihub-topbar">
        <div>
          <h3>Activity in the last 30 days</h3>
          <div className="hint">Model calls and recording time by feature.</div>
        </div>
        {data?.canExport && (
          <button type="button" className="aihub-btn outline" onClick={download}>
            Export CSV
          </button>
        )}
      </div>
      <LoadState loading={reports.loading && !data} error={reports.error} />
      {data && data.rows.length === 0 && <div className="aihub-empty">No activity in this period.</div>}
      {data && data.rows.length > 0 && (
        <table className="aihub-table">
          <thead>
            <tr>
              <th>Feature</th>
              <th>Kind</th>
              <th>Quantity</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r, i) => (
              <tr key={i}>
                <td>{r.feature}</td>
                <td>{r.kind === "recording_minutes" ? "Recording" : "Model calls"}</td>
                <td>
                  {Number(r.quantity).toLocaleString("en-GB")} {r.unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
