import type { VerifiedUser } from "@/app/lib/auth-server";

function permissionMatches(granted: string, requested: string): boolean {
  if (granted === requested || granted === "*") return true;
  return granted.endsWith(".*") && requested.startsWith(granted.slice(0, -1));
}

function can(user: VerifiedUser, permission: string, project?: string | null): boolean {
  return (user.grants ?? []).some((grant) => {
    if (!permissionMatches(grant.permission, permission)) return false;
    if (grant.scope === "workspace") return true;
    return Boolean(project) && grant.projectId === project;
  });
}

function isSameUser(user: VerifiedUser, ownerId: string | null | undefined): boolean {
  if (!ownerId) return false;
  return ownerId === user.oid || Boolean(user.aliases?.includes(ownerId));
}

/** Object ids listed in PROJECT_ADMIN_OIDS, separated by commas. */
export function projectAdminOids(raw: string | undefined = process.env.PROJECT_ADMIN_OIDS): Set<string> {
  return new Set(
    String(raw ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
}

/**
 * A project may be changed or deleted by its owner or by a project administrator.
 * Users signed in with platform tokens administer projects through the project.manage permission.
 */
export function canManageProject(
  user: VerifiedUser,
  ownerOid: string | null | undefined,
  admins = projectAdminOids(),
  projectId?: string | null,
): boolean {
  if (user.platformAuth && can(user, "project.manage", projectId)) return true;
  if ([...admins].some((admin) => isSameUser(user, admin))) return true;
  return isSameUser(user, ownerOid);
}
