import { jwtVerify, createRemoteJWKSet, decodeProtectedHeader, type JWTVerifyGetKey } from "jose";

import { runtimeValue } from "@/app/lib/runtime-config";
import { rawPool } from "@/app/lib/db";
import { resolveHostWorkspace, workspaceForHost, currentWorkspaceId } from "@/app/lib/workspace-context";
import { platformLookupPool } from "@/app/lib/platform-db";

const TENANT_ID = String(runtimeValue("entraTenantId") ?? "");
const CLIENT_ID = String(runtimeValue("entraClientId") ?? "");

const JWKS = createRemoteJWKSet(
  new URL(`https://login.microsoftonline.com/${TENANT_ID}/discovery/v2.0/keys`)
);

export type PermissionGrant = { permission: string; scope: "workspace" | "project"; projectId?: string | null };

export type VerifiedUser = {
  oid: string;
  name: string;
  email: string;
  platformUserId?: string;
  workspaceId?: string;
  rpv?: number;
  grants?: PermissionGrant[];
  aliases?: string[];
  platformAuth?: boolean;
};

/** Per-service Entra verification stays available only during cutover, behind AUTH_LEGACY=1. */
export function legacyAuthEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.AUTH_LEGACY === "1";
}

export function platformJwksUrl(env: Record<string, string | undefined> = process.env): string {
  if (env.PLATFORM_JWKS_URL) return env.PLATFORM_JWKS_URL;
  const base = (env.PLATFORM_API_URL || "http://platform-api:4700").replace(/\/+$/, "");
  return `${base}/.well-known/jwks.json`;
}

let platformKeys: { url: string; keys: JWTVerifyGetKey } | null = null;
let overrideKeys: JWTVerifyGetKey | null = null;

export function setPlatformKeysForTests(keys: JWTVerifyGetKey | null) {
  overrideKeys = keys;
}

function keys(): JWTVerifyGetKey {
  if (overrideKeys) return overrideKeys;
  const url = platformJwksUrl();
  if (!platformKeys || platformKeys.url !== url) platformKeys = { url, keys: createRemoteJWKSet(new URL(url)) };
  return platformKeys.keys;
}

export function permissionMatches(granted: string, requested: string): boolean {
  if (granted === requested || granted === "*") return true;
  if (granted.endsWith(".*")) return requested.startsWith(granted.slice(0, -1));
  return false;
}

/** Checks a permission from the role permissions loaded for the user. */
export function can(user: VerifiedUser | null | undefined, permission: string, project?: string | null): boolean {
  if (!user?.grants) return false;
  return user.grants.some((grant) => {
    if (!permissionMatches(grant.permission, permission)) return false;
    if (grant.scope === "workspace") return true;
    return Boolean(project) && grant.projectId === project;
  });
}

export function isSameUser(user: VerifiedUser, ownerId: string | null | undefined): boolean {
  if (!ownerId) return false;
  return ownerId === user.oid || Boolean(user.aliases?.includes(ownerId));
}

const grantCache = new Map<string, { grants: PermissionGrant[]; expires: number }>();

async function workspaceOfRequest(req: Request): Promise<string | undefined> {
  const current = currentWorkspaceId();
  if (current) return current;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const resolved = await resolveHostWorkspace(rawPool, host);
  return workspaceForHost(resolved, host) ?? undefined;
}

/** Verifies a platform session token issued by platform-api. */
export async function verifyPlatformUser(req: Request, token: string): Promise<VerifiedUser | null> {
  try {
    const { payload, protectedHeader } = await jwtVerify(token, keys(), {
      algorithms: ["EdDSA"],
      issuer: "platform-api",
      audience: "aihub",
    });
    if (protectedHeader.alg !== "EdDSA") return null;
    if (!payload.sub || typeof payload.wid !== "string" || typeof payload.sid !== "string") return null;
    const workspaceId = await workspaceOfRequest(req);
    if (!workspaceId || payload.wid !== workspaceId) return null;

    const platform = platformLookupPool(rawPool);
    const session = await platform.query(
      `select s.id from platform.auth_sessions s
         join platform.memberships m on m.workspace_id = s.workspace_id and m.user_id = s.user_id and m.status = 'active'
        where s.id = $1 and s.user_id = $2 and s.workspace_id = $3 and s.revoked_at is null and s.expires_at > now()`,
      [payload.sid, payload.sub, payload.wid],
    );
    if (!session.rows.length) return null;

    const profile = await platform.query(
      "select legacy_user_id, display_name, primary_email from platform.users_global where id = $1",
      [payload.sub],
    );
    const identities = await platform.query(
      "select subject from platform.workspace_identities where workspace_id = $1 and user_id = $2",
      [payload.wid, payload.sub],
    );
    const rpv = Number(payload.rpv ?? 0);
    const cacheKey = `${payload.wid}:${payload.sub}:${rpv}`;
    let grants = grantCache.get(cacheKey);
    if (!grants || grants.expires < Date.now()) {
      const rows = await platform.query(
        `select rp.permission, a.scope, a.project_id
           from platform.role_assignments a
           join platform.role_permissions rp on rp.role_id = a.role_id
          where a.workspace_id = $1 and a.subject_type = 'user' and a.subject = $2`,
        [payload.wid, payload.sub],
      );
      grants = {
        grants: rows.rows.map((row) => ({
          permission: String(row.permission),
          scope: row.scope === "project" ? ("project" as const) : ("workspace" as const),
          projectId: row.project_id ? String(row.project_id) : null,
        })),
        expires: Date.now() + 60_000,
      };
      grantCache.set(cacheKey, grants);
    }
    const legacy = profile.rows[0]?.legacy_user_id ? String(profile.rows[0].legacy_user_id) : null;
    const aliases = new Set<string>([payload.sub, ...identities.rows.map((row) => String(row.subject))]);
    if (legacy) aliases.add(legacy);
    return {
      oid: legacy ?? payload.sub,
      name: String(profile.rows[0]?.display_name ?? profile.rows[0]?.primary_email ?? "User"),
      email: String(profile.rows[0]?.primary_email ?? ""),
      platformUserId: payload.sub,
      workspaceId: payload.wid,
      rpv,
      grants: grants.grants,
      aliases: [...aliases],
      platformAuth: true,
    };
  } catch (err) {
    console.error("Platform token verification failed:", err instanceof Error ? err.message : err);
    return null;
  }
}

async function verifyLegacyEntraUser(token: string): Promise<VerifiedUser | null> {
  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: `https://login.microsoftonline.com/${TENANT_ID}/v2.0`,
      audience: CLIENT_ID,
      // Tolerate VM/client clock drift so freshly issued tokens are not rejected.
      clockTolerance: 300,
    });
    return {
      oid: String(payload.oid ?? payload.sub),
      name: String(payload.name ?? payload.preferred_username ?? "Unknown"),
      email: String(payload.preferred_username ?? payload.email ?? ""),
    };
  } catch (err) {
    console.error("Token verification failed:", err);
    return null;
  }
}

export async function verifyRequestUser(req: Request): Promise<VerifiedUser | null> {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice("Bearer ".length);
  // Platform session tokens are always verified as platform tokens. During cutover, AUTH_LEGACY=1
  // also accepts Microsoft ID tokens, which use RS256.
  if (legacyAuthEnabled() && !isPlatformToken(token)) return verifyLegacyEntraUser(token);
  return verifyPlatformUser(req, token);
}

/** Platform session tokens are signed with EdDSA; Microsoft ID tokens use RS256. */
export function isPlatformToken(token: string): boolean {
  try {
    return decodeProtectedHeader(token).alg === "EdDSA";
  } catch {
    return false;
  }
}
