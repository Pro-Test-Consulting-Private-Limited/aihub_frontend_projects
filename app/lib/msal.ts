import { PublicClientApplication, Configuration } from "@azure/msal-browser";
import { runtimeValue } from "@/app/lib/runtime-config";

const clientId = String(runtimeValue("entraClientId") ?? "");
const tenantId = String(runtimeValue("entraTenantId") ?? "");
// Back to the site the user signed in from; the runtime value
// only applies during server rendering. Each site's origin must be a registered SPA redirect URI.
const redirectUri =
  typeof window !== "undefined"
    ? `${window.location.origin}/`
    : String(runtimeValue("entraRedirectUri") || "") || "http://localhost:3000/";

const msalConfig: Configuration = {
  auth: {
    clientId,
    authority: tenantId
      ? `https://login.microsoftonline.com/${tenantId}`
      : "https://login.microsoftonline.com/common",
    redirectUri,
  },
  cache: {
    cacheLocation: "sessionStorage",
  },
};

/** App sign-in only. Do not put Graph Teams scopes here. */
export const loginRequest = {
  scopes: ["User.Read"],
};

/**
 * Incremental consent on the same Entra account when listing teams/channels or posting.
 * Not a separate Teams login. Entra app needs these Graph permissions + admin consent.
 */
export const graphTeamsRequest = {
  scopes: [
    "Team.ReadBasic.All",
    "Channel.ReadBasic.All",
    "TeamMember.Read.All",
    "ChannelMessage.Send",
  ],
};

export const msalInstance = new PublicClientApplication(msalConfig);
