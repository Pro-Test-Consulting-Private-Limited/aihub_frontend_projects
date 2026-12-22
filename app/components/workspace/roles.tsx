"use client";

import { useMemo, useState } from "react";
import { platformRequest } from "@/app/lib/platform-session";
import { LoadState, runAction, usePlatformData, type Role } from "./data";

type CatalogEntry = { permission: string; feature: string | null; description: string | null };

export function permissionLicensed(entry: CatalogEntry, licensed: string[]): boolean {
  return !entry.feature || licensed.length === 0 || licensed.includes(entry.feature);
}

export default function Roles() {
  const roles = usePlatformData<{ roles: Role[] }>("/api/workspace/roles");
  const catalog = usePlatformData<{ permissions: CatalogEntry[]; licensedFeatures: string[] }>("/api/workspace/permissions");
  const [editing, setEditing] = useState<{ id?: string; name: string; copyFrom: string; permissions: string[] } | null>(null);
  const [preview, setPreview] = useState<{ role: Role; permissions: Record<string, boolean> } | null>(null);

  const groups = useMemo(() => {
    const map = new Map<string, CatalogEntry[]>();
    for (const entry of catalog.data?.permissions ?? []) {
      const group = entry.permission.split(".")[0];
      map.set(group, [...(map.get(group) ?? []), entry]);
    }
    return [...map.entries()];
  }, [catalog.data]);

  const licensed = catalog.data?.licensedFeatures ?? [];
  const list = roles.data?.roles ?? [];
  const builtIn = list.filter((r) => r.built_in);

  const startCopy = (source: Role) =>
    setEditing({
      name: `${source.name} copy`,
      copyFrom: source.id,
      permissions: source.permissions.filter((p) => {
        const entry = catalog.data?.permissions.find((c) => c.permission === p);
        return entry ? permissionLicensed(entry, licensed) : true;
      }),
    });

  const save = () =>
    runAction(async () => {
      if (!editing) return;
      if (editing.id) {
        await platformRequest(`/api/workspace/roles/${editing.id}`, { method: "PUT", body: { name: editing.name, permissions: editing.permissions } });
      } else {
        await platformRequest("/api/workspace/roles", { body: { name: editing.name, copyFrom: editing.copyFrom, permissions: editing.permissions } });
      }
      setEditing(null);
      await roles.reload();
    }, "Role saved");

  const remove = (role: Role) =>
    runAction(async () => {
      await platformRequest(`/api/workspace/roles/${role.id}`, { method: "DELETE" });
      await roles.reload();
    }, "Role deleted");

  const viewAs = (role: Role) =>
    runAction(async () => {
      const res = await platformRequest<{ permissions: Record<string, boolean> }>("/api/workspace/roles/preview", { body: { roleId: role.id } });
      setPreview({ role, permissions: res.permissions });
    });

  const toggle = (permission: string) =>
    setEditing((e) => (e ? { ...e, permissions: e.permissions.includes(permission) ? e.permissions.filter((p) => p !== permission) : [...e.permissions, permission] } : e));

  return (
    <>
      <div className="aihub-card">
        <h3>Roles</h3>
        <div className="hint">Custom roles are copied from a built-in role and edited with permissions from the catalog.</div>
        <LoadState loading={roles.loading && !roles.data} error={roles.error} />
        <div className="aihub-table-wrap">
          <table className="aihub-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Type</th>
                <th>Permissions</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((role) => (
                <tr key={role.id}>
                  <td>{role.name}</td>
                  <td>
                    <span className={`aihub-badge ${role.built_in ? "muted" : "domain"}`}>{role.built_in ? "Built-in" : `Custom${role.copied_from ? `, from ${role.copied_from}` : ""}`}</span>
                  </td>
                  <td>{role.permissions.length}</td>
                  <td>
                    <div className="aihub-actions">
                      <button type="button" className="aihub-btn ghost small" onClick={() => void viewAs(role)}>
                        View as role
                      </button>
                      {role.built_in ? (
                        <button type="button" className="aihub-btn outline small" onClick={() => startCopy(role)}>
                          Copy to custom role
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="aihub-btn outline small"
                            onClick={() =>
                              setEditing({
                                id: role.id,
                                name: role.name,
                                copyFrom: builtIn.find((b) => b.key === role.copied_from)?.id ?? "",
                                permissions: [...role.permissions],
                              })
                            }
                          >
                            Edit
                          </button>
                          <button type="button" className="aihub-btn danger small" onClick={() => void remove(role)}>
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="aihub-card">
          <h3>{editing.id ? "Edit custom role" : "New custom role"}</h3>
          <div className="aihub-field">
            <label htmlFor="role-name">Name</label>
            <input id="role-name" type="text" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
          </div>
          {groups.map(([group, entries]) => (
            <div key={group} className="aihub-field">
              <label style={{ textTransform: "capitalize" }}>{group}</label>
              <div className="aihub-grid">
                {entries.map((entry) => {
                  const allowed = permissionLicensed(entry, licensed);
                  return (
                    <label key={entry.permission} className="aihub-check" title={entry.description ?? undefined}>
                      <input
                        type="checkbox"
                        disabled={!allowed}
                        checked={editing.permissions.includes(entry.permission)}
                        onChange={() => toggle(entry.permission)}
                      />
                      <span>
                        {entry.permission}
                        {!allowed && <span className="aihub-badge muted" style={{ marginLeft: 6 }}>Not licensed</span>}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="aihub-actions">
            <button type="button" className="aihub-btn primary" disabled={!editing.name.trim()} onClick={() => void save()}>
              Save role
            </button>
            <button type="button" className="aihub-btn ghost" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {preview && (
        <div className="aihub-card">
          <div className="aihub-topbar">
            <h3>View as {preview.role.name}</h3>
            <button type="button" className="aihub-btn ghost small" onClick={() => setPreview(null)}>
              Close preview
            </button>
          </div>
          <div className="hint">What a member with this role can do.</div>
          <div className="aihub-grid">
            {Object.entries(preview.permissions).map(([permission, allowed]) => (
              <div key={permission} className="aihub-check">
                <span className={`aihub-badge ${allowed ? "status" : "muted"}`}>{allowed ? "Allowed" : "Denied"}</span>
                <span>{permission}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
