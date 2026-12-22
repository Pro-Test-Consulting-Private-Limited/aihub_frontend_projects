"use client";

import { useState } from "react";
import { LoadState, usePlatformData } from "./data";

type Row = {
  day: string;
  project_id: string | null;
  feature: string;
  kind: string;
  quantity: string | number;
  unit: string;
  source: string | null;
  input_tokens: string | number | null;
  output_tokens: string | number | null;
  estimated_cost?: string | number | null;
};

export function summarizeUsage(rows: Row[]) {
  let hostedTokens = 0;
  let customerTokens = 0;
  let customerCost = 0;
  let minutes = 0;
  const byFeature = new Map<string, number>();
  for (const row of rows) {
    const quantity = Number(row.quantity) || 0;
    if (row.kind === "recording_minutes") {
      minutes += quantity;
      continue;
    }
    if (row.source && row.source !== "hosted") {
      customerTokens += quantity;
      customerCost += Number(row.estimated_cost ?? 0) || 0;
    } else {
      hostedTokens += quantity;
    }
    byFeature.set(row.feature, (byFeature.get(row.feature) ?? 0) + quantity);
  }
  return { hostedTokens, customerTokens, customerCost, minutes, byFeature: [...byFeature.entries()] };
}

export default function Usage({ cost = false }: { cost?: boolean }) {
  const [days, setDays] = useState(30);
  const usage = usePlatformData<{ daily: Row[]; fairUseTokens: number | null; showCost: boolean }>(`/api/workspace/${cost ? "cost" : "usage"}?days=${days}`);
  const rows = usage.data?.daily ?? [];
  const summary = summarizeUsage(rows);
  const quota = usage.data?.fairUseTokens ?? null;
  const fmt = (n: number) => Math.round(n).toLocaleString("en-GB");

  return (
    <>
      <div className="aihub-card">
        <div className="aihub-topbar">
          <h3>{cost ? "Cost" : "Usage"}</h3>
          <select aria-label="Period" style={{ width: 160 }} value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </div>
        <LoadState loading={usage.loading && !usage.data} error={usage.error} />
        <div className="aihub-tiles">
          <div className="aihub-tile">
            <div className="n">{fmt(summary.hostedTokens)}</div>
            <div className="t">Tokens on the shared hosted model{quota ? ` of ${fmt(Number(quota))} fair-use tokens` : ""}</div>
          </div>
          <div className="aihub-tile">
            <div className="n">{fmt(summary.customerTokens)}</div>
            <div className="t">Tokens on customer models</div>
          </div>
          {cost && (
            <div className="aihub-tile">
              <div className="n">{summary.customerCost.toFixed(2)}</div>
              <div className="t">Estimated cost of customer models, from the prices entered by the owner</div>
            </div>
          )}
          <div className="aihub-tile">
            <div className="n">{summary.minutes.toFixed(1)}</div>
            <div className="t">Recording minutes</div>
          </div>
        </div>
        {quota && !cost && (
          <div style={{ height: 8, borderRadius: 8, background: "var(--line)", overflow: "hidden" }}>
            <div style={{ width: `${Math.min(100, (summary.hostedTokens / Number(quota)) * 100)}%`, height: "100%", background: "linear-gradient(135deg,var(--purple),var(--purple2))" }} />
          </div>
        )}
      </div>
      <div className="aihub-card">
        <h3>By feature</h3>
        {summary.byFeature.length === 0 ? (
          <div className="aihub-empty">No model calls in this period.</div>
        ) : (
          <table className="aihub-table">
            <thead>
              <tr>
                <th>Feature</th>
                <th>Tokens</th>
              </tr>
            </thead>
            <tbody>
              {summary.byFeature.map(([feature, tokens]) => (
                <tr key={feature}>
                  <td>{feature}</td>
                  <td>{fmt(tokens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="aihub-card">
        <h3>Daily detail</h3>
        <div className="aihub-table-wrap">
          <table className="aihub-table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Feature</th>
                <th>Kind</th>
                <th>Quantity</th>
                <th>Source</th>
                {cost && <th>Estimated cost</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{String(r.day).slice(0, 10)}</td>
                  <td>{r.feature}</td>
                  <td>{r.kind === "recording_minutes" ? "Recording" : "Model call"}</td>
                  <td>
                    {fmt(Number(r.quantity))} {r.unit}
                  </td>
                  <td>{r.source || "hosted"}</td>
                  {cost && <td>{r.estimated_cost == null ? "-" : Number(r.estimated_cost).toFixed(4)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
