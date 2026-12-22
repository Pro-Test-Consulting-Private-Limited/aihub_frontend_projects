"use client";

/** Calls to the control panel API through /control/api, which the control panel frontend forwards to platform-api in control mode. */

export const CONTROL_API_BASE = "/control/api";

export const CONTROL_TABS = [
  { href: "/", label: "Customers" },
  { href: "/releases", label: "Releases and rollouts" },
  { href: "/trials", label: "Trials" },
  { href: "/operations", label: "Operations" },
  { href: "/demo", label: "Demo workspace" },
  { href: "/audit", label: "Audit log" },
  { href: "/staff", label: "Staff" },
];

export class ControlRequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type StepUpPrompt = (reason: string) => Promise<boolean>;
let stepUpPrompt: StepUpPrompt | null = null;

/** Registers the dialog that asks for the password and authentication code before sensitive actions. */
export function setStepUpPrompt(prompt: StepUpPrompt | null) {
  stepUpPrompt = prompt;
}

async function send<T>(path: string, method: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> & T }> {
  const res = await fetch(`${CONTROL_API_BASE}${path}`, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "content-type": "application/json",
      ...(method !== "GET" ? { "x-control-request": "1" } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const parsed = (await res.json().catch(() => ({}))) as Record<string, unknown> & T;
  return { status: res.status, body: parsed };
}

export async function controlRequest<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = init.method ?? "GET";
  let result = await send<T>(path, method, init.body);
  if (result.status === 428 && stepUpPrompt) {
    const confirmed = await stepUpPrompt(String(result.body.error ?? "Confirm your identity"));
    if (confirmed) result = await send<T>(path, method, init.body);
  }
  if (result.status < 200 || result.status >= 300) {
    throw new ControlRequestError(result.status, String(result.body.error ?? `Request failed (${result.status})`));
  }
  return result.body as T;
}

/** Confirms the staff password and a current authentication code for sensitive actions. */
export async function confirmStepUp(password: string, code: string): Promise<void> {
  await controlRequest("/control/auth/step-up", { method: "POST", body: { password, code } });
}

export type Customer = {
  id: string;
  slug: string;
  name: string;
  status: string;
  installType: string;
  isolation: string;
  isDemo: boolean;
  plan: string | null;
  licenseExpiresAt: string | null;
  version: string | null;
  health: string | null;
  rolloutRing: string;
  trialEndsAt: string | null;
  deleteAfter: string | null;
  shared: boolean;
  usage: "Not shared" | { users: number; projects: number | null; runs30d: number | null; lastActive: string | null };
  activeOwners: number;
};

export function statusBadge(status: string) {
  if (status === "active") return "aihub-badge status";
  if (status === "suspended" || status === "deleting") return "aihub-badge fail";
  return "aihub-badge warn";
}

export function installTypeLabel(type: string) {
  return type === "shared" ? "Shared" : type === "customer_cloud" ? "Customer cloud" : type === "on_prem" ? "On-prem" : type;
}
