"use client";

import { useState } from "react";
import { platformRequest } from "@/app/lib/platform-session";
import { formatDate, LoadState, runAction, usePlatformData, type Role } from "./data";

type Member = {
  user_id: string;
  status: "active" | "archived" | "invited";
  joined_at: string | null;
  archived_reason: string | null;
  primary_email: string | null;
  display_name: string | null;
  roles: { id: string; key: string; name: string; scope: string; projectId: string | null }[];
};

type Invitation = { id: string; email: string; role_id: string | null; expires_at: string };

export default function Members({ meId }: { meId?: string }) {
  const [includeArchived, setIncludeArchived] = useState(false);
  const members = usePlatformData<{ members: Member[]; invitations: Invitation[] }>(`/api/workspace/members${includeArchived ? "?archived=1" : ""}`);
  const roles = usePlatformData<{ roles: Role[] }>("/api/workspace/roles");
  const outbox = usePlatformData<{ messages: { to: string; subject: string; text: string; sentAt: string }[] }>("/auth/admin/outbox");
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState("");
  const [link, setLink] = useState<string | null>(null);

  const invite = () =>
    runAction(async () => {
      const res = await platformRequest<{ link?: string }>("/auth/invitations", { body: { email, roleId: roleId || undefined } });
      setLink(res.link ?? null);
      setEmail("");
      await members.reload();
      await outbox.reload();
    }, "Invitation sent");

  const changeRole = (member: Member, nextRole: string) =>
    runAction(async () => {
      await platformRequest(`/api/workspace/members/${member.user_id}/role`, { method: "PUT", body: { roleId: nextRole } });
      await members.reload();
    }, "Role updated");

  const setArchived = (member: Member, archive: boolean) =>
    runAction(async () => {
      await platformRequest(`/api/workspace/members/${member.user_id}/${archive ? "archive" : "restore"}`, { method: "POST", body: {} });
      await members.reload();
    }, archive ? "Member archived" : "Member restored");

  const roleOptions = roles.data?.roles ?? [];

  return (
    <>
      <div className="aihub-card">
        <h3>Invite a colleague</h3>
        <div className="hint">Invitations expire after 7 days and can be used once.</div>
        <div className="aihub-grid">
          <div className="aihub-field">
            <label htmlFor="invite-email">Email</label>
            <input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
          </div>
          <div className="aihub-field">
            <label htmlFor="invite-role">Role</label>
            <select id="invite-role" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
              <option value="">Viewer</option>
              {roleOptions
                .filter((r) => r.key !== "viewer")
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
            </select>
          </div>
        </div>
        <div className="aihub-actions">
          <button type="button" className="aihub-btn primary" disabled={!email.includes("@")} onClick={() => void invite()}>
            Send invitation
          </button>
        </div>
        {link && (
          <div className="aihub-notice" style={{ marginTop: 14 }}>
            Email delivery uses the console driver. Share this link with the invitee. It is shown only once.
            <div className="aihub-code" style={{ marginTop: 6 }}>
              {link}
            </div>
          </div>
        )}
      </div>

      <div className="aihub-card">
        <div className="aihub-view-card-head aihub-topbar" style={{ marginBottom: 10 }}>
          <h3>Members</h3>
          <label className="aihub-check">
            <input type="checkbox" checked={includeArchived} onChange={(e) => setIncludeArchived(e.target.checked)} /> Show archived members
          </label>
        </div>
        <LoadState loading={members.loading && !members.data} error={members.error} />
        {members.data && (
          <div className="aihub-table-wrap">
            <table className="aihub-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Joined</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {members.data.members.map((m) => {
                  const workspaceRole = m.roles.find((r) => r.scope === "workspace") ?? m.roles[0];
                  return (
                    <tr key={m.user_id}>
                      <td>{m.display_name || "-"}</td>
                      <td>{m.primary_email || "-"}</td>
                      <td>
                        {m.status === "archived" ? (
                          workspaceRole?.name ?? "-"
                        ) : (
                          <select
                            aria-label={`Role for ${m.primary_email ?? m.display_name ?? "member"}`}
                            value={workspaceRole?.id ?? ""}
                            onChange={(e) => void changeRole(m, e.target.value)}
                          >
                            {!workspaceRole && <option value="">No role</option>}
                            {roleOptions.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td>
                        <span className={`aihub-badge ${m.status === "active" ? "status" : m.status === "invited" ? "warn" : "muted"}`}>{m.status}</span>
                      </td>
                      <td>{formatDate(m.joined_at)}</td>
                      <td>
                        {m.user_id !== meId &&
                          (m.status === "archived" ? (
                            <button type="button" className="aihub-btn outline small" onClick={() => void setArchived(m, false)}>
                              Restore
                            </button>
                          ) : (
                            <button type="button" className="aihub-btn danger small" onClick={() => void setArchived(m, true)}>
                              Archive
                            </button>
                          ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {members.data && members.data.invitations.length > 0 && (
        <div className="aihub-card">
          <h3>Pending invitations</h3>
          <div className="aihub-table-wrap">
            <table className="aihub-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Expires</th>
                </tr>
              </thead>
              <tbody>
                {members.data.invitations.map((i) => (
                  <tr key={i.id}>
                    <td>{i.email}</td>
                    <td>{roleOptions.find((r) => r.id === i.role_id)?.name ?? "Viewer"}</td>
                    <td>{formatDate(i.expires_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {outbox.data && outbox.data.messages.length > 0 && (
        <div className="aihub-card">
          <h3>Messages sent through the console mail driver</h3>
          <div className="aihub-table-wrap">
            <table className="aihub-table">
              <thead>
                <tr>
                  <th>To</th>
                  <th>Subject</th>
                  <th>Sent</th>
                </tr>
              </thead>
              <tbody>
                {outbox.data.messages.map((m, i) => (
                  <tr key={i}>
                    <td>{m.to}</td>
                    <td>{m.subject}</td>
                    <td>{formatDate(m.sentAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
