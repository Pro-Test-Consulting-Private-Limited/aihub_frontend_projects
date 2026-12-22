/**
 * Runtime configuration.
 * Values come from /config.json, which the server renders from its environment at request time,
 * and are placed on window.__APP_CONFIG__ before the application code runs.
 * Server code reads the same environment variables at runtime.
 */

export type RuntimeConfig = {
  apiBaseUrl: string;
  apiBaseUrlVersion: string;
  clarifyApiBaseUrl: string;
  apiAgentBaseUrl: string;
  securityAgentBaseUrl: string;
  appatlasApi: string;
  entraClientId: string;
  entraTenantId: string;
  entraRedirectUri: string;
  figmaIntegration: boolean;
  sitUiV2: string;
  posturePreview: boolean;
  replayFrostSensitive: boolean;
  bypassProjectId: string;
  bypassAppUrl: string;
  authBypassLocal: boolean;
  workspace?: { id: string; slug: string; name: string } | null;
  productName?: string;
  mode?: "workspace" | "control";
  productDomain?: string;
};

/** Environment variable for each config key. Runtime names are preferred; the older public names are read at runtime too. */
const ENV_KEYS: Record<keyof Omit<RuntimeConfig, "workspace" | "productName" | "mode" | "productDomain">, string[]> = {
  apiBaseUrl: ["API_BASE_URL", "NEXT_PUBLIC_API_BASE_URL"],
  apiBaseUrlVersion: ["API_BASE_URL_VERSION", "NEXT_PUBLIC_API_BASE_URL_VERSION"],
  clarifyApiBaseUrl: ["CLARIFY_API_BASE_URL", "NEXT_PUBLIC_CLARIFY_API_BASE_URL"],
  apiAgentBaseUrl: ["API_AGENT_BASE_URL", "NEXT_PUBLIC_API_AGENT_BASE_URL"],
  securityAgentBaseUrl: ["SECURITY_AGENT_BASE_URL", "NEXT_PUBLIC_SECURITY_AGENT_BASE_URL"],
  appatlasApi: ["APPATLAS_API", "APPATLAS_API_INTERNAL", "NEXT_PUBLIC_APPATLAS_API"],
  entraClientId: ["MICROSOFT_ENTRA_CLIENT_ID", "NEXT_PUBLIC_MICROSOFT_ENTRA_CLIENT_ID"],
  entraTenantId: ["MICROSOFT_ENTRA_TENANT_ID", "NEXT_PUBLIC_MICROSOFT_ENTRA_TENANT_ID"],
  entraRedirectUri: ["MICROSOFT_ENTRA_AD_REDIRECT_URI", "NEXT_PUBLIC_MICROSOFT_ENTRA_AD_REDIRECT_URI"],
  figmaIntegration: ["FIGMA_INTEGRATION", "NEXT_PUBLIC_FIGMA_INTEGRATION"],
  sitUiV2: ["SIT_UI_V2", "NEXT_PUBLIC_SIT_UI_V2"],
  posturePreview: ["POSTURE_PREVIEW", "NEXT_PUBLIC_POSTURE_PREVIEW"],
  replayFrostSensitive: ["REPLAY_FROST_SENSITIVE", "NEXT_PUBLIC_REPLAY_FROST_SENSITIVE"],
  bypassProjectId: ["BYPASS_PROJECT_ID", "NEXT_PUBLIC_BYPASS_PROJECT_ID"],
  bypassAppUrl: ["BYPASS_APP_URL", "NEXT_PUBLIC_BYPASS_APP_URL"],
  authBypassLocal: ["AUTH_BYPASS_LOCAL", "NEXT_PUBLIC_AUTH_BYPASS_LOCAL"],
};

const BOOLEAN_KEYS = new Set<string>(["figmaIntegration", "posturePreview", "replayFrostSensitive", "authBypassLocal"]);

function readEnv(env: Record<string, string | undefined>, names: string[]): string {
  for (const name of names) {
    const value = env[name];
    if (value !== undefined && value !== "") return value;
  }
  return "";
}

/** Builds the public runtime configuration from environment variables. */
export function runtimeConfigFromEnv(env: Record<string, string | undefined> = process.env): RuntimeConfig {
  const out: Record<string, unknown> = {};
  for (const [key, names] of Object.entries(ENV_KEYS)) {
    const value = readEnv(env, names);
    out[key] = BOOLEAN_KEYS.has(key) ? value === "1" : value;
  }
  out.mode = env.APP_MODE === "control" ? "control" : "workspace";
  out.productDomain = (env.PRODUCT_DOMAIN || "").trim().toLowerCase();
  return out as RuntimeConfig;
}

declare global {
  interface Window {
    __APP_CONFIG__?: RuntimeConfig;
  }
}

/** Configuration available to the current code: injected config in the browser, environment on the server. */
export function getRuntimeConfig(): RuntimeConfig {
  if (typeof window !== "undefined" && window.__APP_CONFIG__) return window.__APP_CONFIG__;
  return runtimeConfigFromEnv();
}

export function runtimeValue<K extends keyof RuntimeConfig>(key: K): RuntimeConfig[K] {
  return getRuntimeConfig()[key];
}

/** JSON safe to embed in an inline script. */
export function serializeRuntimeConfig(config: RuntimeConfig): string {
  return JSON.stringify(config).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
