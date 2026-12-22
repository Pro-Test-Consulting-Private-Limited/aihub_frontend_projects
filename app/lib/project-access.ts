import type { VerifiedUser } from "@/app/lib/auth-server";

/** Object ids listed in PROJECT_ADMIN_OIDS, separated by commas. */
export function projectAdminOids(raw: string | undefined = process.env.PROJECT_ADMIN_OIDS): Set<string> {
  return new Set(
    String(raw ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
}

/** A project may be changed or deleted by its owner or by a configured project administrator. */
export function canManageProject(user: VerifiedUser, ownerOid: string | null | undefined, admins = projectAdminOids()): boolean {
  if (admins.has(user.oid)) return true;
  return Boolean(ownerOid) && ownerOid === user.oid;
}
