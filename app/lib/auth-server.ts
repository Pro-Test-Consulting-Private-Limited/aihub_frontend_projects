import { jwtVerify, createRemoteJWKSet } from "jose";

import { runtimeValue } from "@/app/lib/runtime-config";

const TENANT_ID = String(runtimeValue("entraTenantId") ?? "");
const CLIENT_ID = String(runtimeValue("entraClientId") ?? "");

const JWKS = createRemoteJWKSet(
  new URL(`https://login.microsoftonline.com/${TENANT_ID}/discovery/v2.0/keys`)
);

export type VerifiedUser = { oid: string; name: string; email: string };

export async function verifyRequestUser(req: Request): Promise<VerifiedUser | null> {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice("Bearer ".length);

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