import { runtimeValue } from "@/app/lib/runtime-config";

/**
 * On an AI Hub site, the site's own origin: each site's nginx routes the APIs to its backends.
 * The host selects the workspace. On the server and on localhost this is undefined.
 */
export const siteOrigin = (): string | undefined => {
  if (typeof window === "undefined") return undefined;
  const host = window.location.hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") return undefined;
  return window.location.origin;
};

export const getBaseUrl = () => (siteOrigin() ? `${siteOrigin()}/` : String(runtimeValue("apiBaseUrl") ?? ""));
export const getBaseUrlVersion = () => String(runtimeValue("apiBaseUrlVersion") ?? "");
export const getClarifyApiBase = () => siteOrigin() || String(runtimeValue("clarifyApiBaseUrl") || "") || "http://localhost:4000";

/**
 * API Test Scenario Agent (Swagger quality + contract/data/functional runs on App Atlas).
 * On AI Hub sites: same-origin `/api-agent` (nginx → VM container). Local: localhost:4500.
 */
export const getApiAgentBase = () =>
  (
    String(runtimeValue("apiAgentBaseUrl") || "") ||
    (siteOrigin() ? `${siteOrigin()}/api-agent` : "http://localhost:4500")
  ).replace(/\/$/, "");

/**
 * Security Test Agent (credential stuffing + guided checks on the App Atlas Security tab).
 * On AI Hub sites: same-origin `/security-agent` (nginx → VM container). Local: localhost:4600.
 */
export const getSecurityAgentBase = () =>
  (
    String(runtimeValue("securityAgentBaseUrl") || "") ||
    (siteOrigin() ? `${siteOrigin()}/security-agent` : "http://localhost:4600")
  ).replace(/\/$/, "");

export const getActionDrivenTestCaseGeneratorSite = () => `${siteOrigin() || windowOrigin()}/vnc_lite.html`;

function windowOrigin() {
  return typeof window !== "undefined" ? window.location.origin : "";
}

export const SELF_HEALING_SPEC =
  "cypress/e2e/BDD/Smoke/NewAdvisor/02_Checkout.feature";

// Constants kept for existing imports. They read the runtime configuration when accessed.
function lazy(read: () => string): string {
  return {
    toString: read,
    valueOf: read,
    [Symbol.toPrimitive]: read,
    replace: (...args: Parameters<string["replace"]>) => read().replace(...args),
  } as unknown as string;
}

export const BASE_URL = lazy(getBaseUrl);
export const BASE_URL_VERSION = lazy(getBaseUrlVersion);
export const CLARIFY_API_BASE = lazy(getClarifyApiBase);
export const API_AGENT_BASE = lazy(getApiAgentBase);
export const SECURITY_AGENT_BASE = lazy(getSecurityAgentBase);
export const ACTION_DRIVEN_TEST_CASE_GENERATOR_SITE = lazy(getActionDrivenTestCaseGeneratorSite);
