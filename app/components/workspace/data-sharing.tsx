"use client";

import { platformRequest } from "@/app/lib/platform-session";
import { formatDate, LoadState, runAction, usePlatformData } from "./data";

type Level = { level: number; name: string; description: string; required: boolean; example: Record<string, unknown> };
type Sharing = {
  level: number;
  levels: Level[];
  log: { level: number; payload: unknown; sent_at: string }[];
  installType: string;
  optInPrompt: boolean;
};

export default function DataSharing({ compact = false }: { compact?: boolean }) {
  const sharing = usePlatformData<Sharing>("/api/workspace/sharing");

  const choose = (level: number) =>
    runAction(async () => {
      await platformRequest("/api/workspace/sharing", { method: "PUT", body: { level } });
      await sharing.reload();
    }, "Data sharing preference saved");

  const data = sharing.data;
  return (
    <>
      <div className="aihub-card">
        <h3>{compact ? "Data sharing (optional)" : "Data sharing"}</h3>
        <div className="hint">Choose what this workspace shares with Pro-Test. Each level includes the levels below it.</div>
        <LoadState loading={sharing.loading && !data} error={sharing.error} />
        {data?.optInPrompt && (
          <div className="aihub-notice">Usage summary sharing is off for this installation. You can turn it on below.</div>
        )}
        {data && (
          <div className="aihub-grid">
            {data.levels.map((level) => (
              <div key={level.level} className={`aihub-option ${data.level >= level.level ? "selected" : ""}`}>
                <label className="aihub-check">
                  <input
                    type="radio"
                    name="sharing-level"
                    disabled={level.required}
                    checked={data.level === level.level || (level.required && data.level === 0)}
                    onChange={() => void choose(level.level)}
                  />
                  <b>
                    Level {level.level}: {level.name}
                  </b>
                  {level.required && <span className="aihub-badge muted">Required</span>}
                </label>
                <div className="aihub-helper" style={{ marginBottom: 8 }}>
                  {level.description}
                </div>
                <div className="aihub-label">Example payload</div>
                <pre className="aihub-code">{JSON.stringify(level.example, null, 2)}</pre>
              </div>
            ))}
          </div>
        )}
      </div>
      {data && !compact && (
        <div className="aihub-card">
          <h3>Log of what was sent</h3>
          {data.log.length === 0 ? (
            <div className="aihub-empty">Nothing has been sent yet.</div>
          ) : (
            <div className="aihub-table-wrap">
              <table className="aihub-table">
                <thead>
                  <tr>
                    <th>Sent</th>
                    <th>Level</th>
                    <th>Payload</th>
                  </tr>
                </thead>
                <tbody>
                  {data.log.map((entry, i) => (
                    <tr key={i}>
                      <td>{formatDate(entry.sent_at)}</td>
                      <td>{entry.level}</td>
                      <td>
                        <pre className="aihub-code">{JSON.stringify(entry.payload, null, 2)}</pre>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}
