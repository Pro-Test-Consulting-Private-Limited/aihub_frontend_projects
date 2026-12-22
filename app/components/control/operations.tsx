"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { formatDate } from "@/app/components/workspace/data";
import { CONTROL_API_BASE, controlRequest, installTypeLabel } from "./control-api";

type Probe = { service: string; environment: string; state: string; status: number | null; durationMs: number | null; checkedAt: string };
type StatusData = { checkedAt: string | null; probes: Probe[]; history: Probe[]; environments: string[]; available: boolean };
type LogLine = {
  ts: string;
  container: string;
  workspace: string | null;
  route: string | null;
  status: number | null;
  durationMs: number | null;
  level: string;
  errorCode: string | null;
};
type Capacity = {
  available: boolean;
  updatedAt: string | null;
  stale?: boolean;
  host: { cpuPct: number; memUsedMb: number; memTotalMb: number; cpus: number } | null;
  containers: { name: string; cpuPct: number | null; memMb: number }[];
  sessions: { active: number; max: number; items: { id: string; workspace: string; ageSeconds: number }[] };
  queues: Record<string, number>;
  stopResults: { id: string; sessionId: string; ok: boolean; finishedAt: string }[];
};
type Installation = { id: string; install_type: string; version: string | null; last_seen: string | null; health: string | null; workspace: string | null };

function stateBadge(state: string) {
  if (state === "up") return "aihub-badge status";
  if (state === "down") return "aihub-badge fail";
  if (state === "degraded") return "aihub-badge warn";
  return "aihub-badge muted";
}

function age(seconds: number) {
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

function StatusView() {
  const [data, setData] = useState<StatusData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setData(await controlRequest<StatusData>("/api/control/operations/status"));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load status");
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    const interval = setInterval(() => void load(), 30_000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [load]);

  const services = [...new Set((data?.probes ?? []).map((p) => p.service))];
  const environments = data?.environments ?? [];
  return (
    <>
      {error && <div className="aihub-error">{error}</div>}
      <div className="aihub-card">
        <h3>Health probes</h3>
        <div className="hint">Each service in each environment, checked every minute. Last check {formatDate(data?.checkedAt ?? null)}.</div>
        {data && !data.available && <div className="aihub-empty">No health probes have been recorded yet.</div>}
        <div className="aihub-table-wrap">
          <table className="aihub-table">
            <thead>
              <tr>
                <th>Service</th>
                {environments.map((env) => <th key={env}>{env}</th>)}
              </tr>
            </thead>
            <tbody>
              {services.map((service) => (
                <tr key={service}>
                  <td><b>{service}</b></td>
                  {environments.map((env) => {
                    const p = data?.probes.find((x) => x.service === service && x.environment === env);
                    return (
                      <td key={env}>
                        {p ? (
                          <>
                            <span className={stateBadge(p.state)}>{p.state}</span>
                            <div className="aihub-helper">{p.status ?? "-"} · {p.durationMs ?? "-"} ms</div>
                          </>
                        ) : "-"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="aihub-card">
        <h3>Health history</h3>
        <div className="hint">State changes per service and environment.</div>
        <div className="aihub-table-wrap">
          <table className="aihub-table">
            <thead><tr><th>When</th><th>Service</th><th>Environment</th><th>State</th><th>Status</th></tr></thead>
            <tbody>
              {[...(data?.history ?? [])].reverse().slice(0, 100).map((h, i) => (
                <tr key={i}><td>{formatDate(h.checkedAt)}</td><td>{h.service}</td><td>{h.environment}</td><td><span className={stateBadge(h.state)}>{h.state}</span></td><td>{h.status ?? "-"}</td></tr>
              ))}
              {data && !data.history.length && <tr><td colSpan={5} className="aihub-empty">No history yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function LogsView() {
  const [lines, setLines] = useState<LogLine[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [summary, setSummary] = useState<Record<string, { errors: number; warnings: number }>>({});
  const [q, setQ] = useState("");
  const [container, setContainer] = useState("");
  const [workspace, setWorkspace] = useState("");
  const [level, setLevel] = useState("all");
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const view = useRef<HTMLDivElement>(null);

  const query = useCallback(() => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (container) params.set("container", container);
    if (workspace) params.set("workspace", workspace);
    if (level !== "all") params.set("level", level);
    params.set("limit", "500");
    return params.toString();
  }, [q, container, workspace, level]);

  const load = useCallback(async () => {
    try {
      const res = await controlRequest<{ lines: LogLine[]; sources: string[]; summary: Record<string, { errors: number; warnings: number }> }>(`/api/control/operations/logs?${query()}`);
      setLines(res.lines);
      setSources(res.sources);
      setSummary(res.summary);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load logs");
    }
  }, [query]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 250);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (!live) return;
    const source = new EventSource(`${CONTROL_API_BASE}/api/control/operations/logs/stream?${query()}`, { withCredentials: true });
    source.addEventListener("lines", (event) => {
      const next = JSON.parse((event as MessageEvent).data) as LogLine[];
      setLines((current) => [...current, ...next].slice(-1000));
    });
    source.onerror = () => setError("Live stream disconnected; reconnecting");
    return () => source.close();
  }, [live, query]);

  useEffect(() => {
    if (live && view.current) view.current.scrollTop = view.current.scrollHeight;
  }, [lines, live]);

  const errors = Object.values(summary).reduce((n, s) => n + s.errors, 0);
  const warnings = Object.values(summary).reduce((n, s) => n + s.warnings, 0);

  return (
    <>
      {error && <div className="aihub-error">{error}</div>}
      <div className="aihub-tiles">
        <div className="aihub-tile"><div className="n">{errors}</div><div className="t">Errors in the last hour</div></div>
        <div className="aihub-tile"><div className="n">{warnings}</div><div className="t">Warnings in the last hour</div></div>
        <div className="aihub-tile"><div className="n">{sources.length}</div><div className="t">Containers</div></div>
      </div>
      <div className="aihub-card">
        <h3>Logs</h3>
        <div className="hint">Scrubbed infrastructure logs: time, container, workspace, route, status, duration and error code.</div>
        <div className="aihub-grid">
          <div className="aihub-field">
            <label htmlFor="log-q">Search</label>
            <input id="log-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Route, status or error code" />
          </div>
          <div className="aihub-field">
            <label htmlFor="log-container">Container</label>
            <select id="log-container" value={container} onChange={(e) => setContainer(e.target.value)}>
              <option value="">All containers</option>
              {sources.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="aihub-field">
            <label htmlFor="log-workspace">Workspace slug</label>
            <input id="log-workspace" type="text" value={workspace} onChange={(e) => setWorkspace(e.target.value.trim().toLowerCase())} placeholder="acme" />
          </div>
          <div className="aihub-field">
            <label htmlFor="log-level">Level</label>
            <select id="log-level" value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value="all">All</option>
              <option value="error">Errors</option>
              <option value="warn">Warnings</option>
              <option value="info">Info</option>
            </select>
          </div>
        </div>
        <label className="aihub-check">
          <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} /> Live stream
        </label>
        <div className="aihub-code aihub-log-view mt-3" ref={view}>
          <div className="line aihub-helper"><span>Time</span><span>Container</span><span>Workspace</span><span>Route</span><span>Status</span><span>Duration</span></div>
          {lines.map((l, i) => (
            <div key={`${l.ts}-${i}`} className={`line ${l.level}`}>
              <span>{new Date(l.ts).toLocaleString()}</span>
              <span>{l.container}</span>
              <span>{l.workspace ?? "-"}</span>
              <span>{l.route ?? "-"}{l.errorCode ? ` · ${l.errorCode}` : ""}</span>
              <span>{l.status ?? "-"}</span>
              <span>{l.durationMs === null ? "-" : `${l.durationMs} ms`}</span>
            </div>
          ))}
          {!lines.length && <div className="aihub-empty">No log lines match.</div>}
        </div>
      </div>
    </>
  );
}

function CapacityView({ canStop }: { canStop: boolean }) {
  const [data, setData] = useState<Capacity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setData(await controlRequest<Capacity>("/api/control/operations/capacity"));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load capacity");
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    const interval = setInterval(() => void load(), 15_000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [load]);

  async function stop(id: string) {
    if (!window.confirm(`Stop recording session ${id}? The recording ends and the slot is freed.`)) return;
    try {
      await controlRequest(`/api/control/operations/sessions/${encodeURIComponent(id)}/stop`, { method: "POST", body: {} });
      toast.success("Stop requested");
      setTimeout(() => void load(), 3000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not stop the session");
    }
  }

  const memPct = data?.host && data.host.memTotalMb ? Math.round((data.host.memUsedMb / data.host.memTotalMb) * 100) : null;
  return (
    <>
      {error && <div className="aihub-error">{error}</div>}
      {data && !data.available && <div className="aihub-empty">No capacity data has been reported yet.</div>}
      {data?.stale && <div className="aihub-notice">Capacity data is more than two minutes old.</div>}
      <div className="aihub-tiles">
        <div className="aihub-tile"><div className="n">{data?.host ? `${data.host.cpuPct}%` : "-"}</div><div className="t">CPU ({data?.host?.cpus ?? "-"} cores)</div></div>
        <div className="aihub-tile"><div className="n">{memPct === null ? "-" : `${memPct}%`}</div><div className="t">Memory {data?.host ? `${data.host.memUsedMb} / ${data.host.memTotalMb} MB` : ""}</div></div>
        <div className="aihub-tile"><div className="n">{data ? `${data.sessions.active} / ${data.sessions.max}` : "-"}</div><div className="t">Recording-session slots</div></div>
        {Object.entries(data?.queues ?? {}).map(([name, n]) => (
          <div key={name} className="aihub-tile"><div className="n">{n}</div><div className="t">Queue: {name}</div></div>
        ))}
      </div>
      <div className="aihub-card">
        <h3>Recording sessions</h3>
        <div className="hint">Session id, workspace and age. Stop a session only to free capacity in an emergency. Every stop is recorded in the audit log.</div>
        <div className="aihub-table-wrap">
          <table className="aihub-table">
            <thead><tr><th>Session</th><th>Workspace</th><th>Age</th><th></th></tr></thead>
            <tbody>
              {(data?.sessions.items ?? []).map((s) => (
                <tr key={s.id}>
                  <td>{s.id}</td>
                  <td>{s.workspace}</td>
                  <td>{age(s.ageSeconds)}</td>
                  <td>{canStop && <button className="aihub-btn danger small" type="button" onClick={() => void stop(s.id)}>Stop session</button>}</td>
                </tr>
              ))}
              {data && !data.sessions.items.length && <tr><td colSpan={4} className="aihub-empty">No active recording sessions.</td></tr>}
            </tbody>
          </table>
        </div>
        {(data?.stopResults ?? []).length > 0 && (
          <div className="aihub-helper mt-3">
            Recent stop requests: {data!.stopResults.map((r) => `${r.sessionId} ${r.ok ? "stopped" : "failed"}`).join(", ")}
          </div>
        )}
      </div>
      <div className="aihub-card">
        <h3>Containers</h3>
        <div className="aihub-table-wrap">
          <table className="aihub-table">
            <thead><tr><th>Container</th><th>CPU</th><th>Memory</th></tr></thead>
            <tbody>
              {(data?.containers ?? []).map((c) => (
                <tr key={c.name}><td>{c.name}</td><td>{c.cpuPct === null ? "-" : `${c.cpuPct}%`}</td><td>{c.memMb} MB</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function InstallationsView() {
  const [data, setData] = useState<{ installations: Installation[] } | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      controlRequest<{ installations: Installation[] }>("/api/control/operations").then(setData).catch(() => setData({ installations: [] }));
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="aihub-card">
      <h3>Installations</h3>
      <div className="aihub-table-wrap">
        <table className="aihub-table">
          <thead><tr><th>Workspace</th><th>Install type</th><th>Version</th><th>Health</th><th>Last seen</th></tr></thead>
          <tbody>
            {(data?.installations ?? []).map((i) => (
              <tr key={i.id}><td>{i.workspace ?? "-"}</td><td>{installTypeLabel(i.install_type)}</td><td>{i.version ?? "-"}</td><td>{i.health ?? "-"}</td><td>{formatDate(i.last_seen)}</td></tr>
            ))}
            {data && !data.installations.length && <tr><td colSpan={5} className="aihub-empty">No installations reported.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Operations({ roles = [] }: { roles?: string[] }) {
  const [tab, setTab] = useState<"status" | "logs" | "capacity" | "installations">("status");
  const tabs = [
    { id: "status", label: "Status" },
    { id: "logs", label: "Logs" },
    { id: "capacity", label: "Capacity" },
    { id: "installations", label: "Installations" },
  ] as const;
  return (
    <>
      <div className="aihub-subtabs" role="tablist" aria-label="Operations">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`aihub-btn small ${tab === t.id ? "primary" : "outline"}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === "status" && <StatusView />}
      {tab === "logs" && <LogsView />}
      {tab === "capacity" && <CapacityView canStop={roles.includes("super_admin")} />}
      {tab === "installations" && <InstallationsView />}
    </>
  );
}
