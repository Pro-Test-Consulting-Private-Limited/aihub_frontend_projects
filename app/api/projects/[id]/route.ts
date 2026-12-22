import { NextResponse } from "next/server";
import { pool } from "@/app/lib/db";
import { verifyRequestUser } from "@/app/lib/auth-server";
import { canManageProject } from "@/app/lib/project-access";

async function authorizeProjectChange(req: Request, id: string): Promise<NextResponse | null> {
  const user = await verifyRequestUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { rows } = await pool.query(`SELECT owner_oid FROM projects WHERE id = $1`, [id]);
  if (rows.length === 0) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  if (!canManageProject(user, rows[0].owner_oid, undefined, id)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const denied = await authorizeProjectChange(req, id);
  if (denied) return denied;

  const updates = await req.json();
  delete updates.owner; // owner is never accepted from the client  -  set once at creation only
  delete updates.owner_oid;
  delete updates.ownerOid;
  delete updates.workspace; // the workspace belongs to the request host and cannot be changed

  const columnMap: Record<string, string> = {
    name: "name", description: "description", workspace: "workspace",
    department: "department", applicationUrl: "application_url",
    authRequired: "auth_required", authType: "auth_type", status: "status",
  };

  const fields = Object.keys(updates).filter((f) => columnMap[f]);
  if (fields.length === 0) return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });

  const setClauses = fields.map((f, i) => `${columnMap[f]} = $${i + 2}`);
  const values = fields.map((f) => updates[f]);

  await pool.query(
    `UPDATE projects SET ${setClauses.join(", ")}, updated_at = now() WHERE id = $1`,
    [id, ...values]
  );

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const denied = await authorizeProjectChange(req, id);
  if (denied) return denied;

  const result = await pool.query(`DELETE FROM projects WHERE id = $1`, [id]);

  if (result.rowCount === 0) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
