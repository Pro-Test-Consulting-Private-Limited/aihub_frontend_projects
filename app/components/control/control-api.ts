"use client";

/** Calls to the control panel API through the same-origin platform proxy. */

export const CONTROL_TABS = [
  { href: "/control", label: "Customers" },
  { href: "/control/releases", label: "Releases and rollouts" },
  { href: "/control/trials", label: "Trials" },
  { href: "/control/operations", label: "Operations" },
  { href: "/control/demo", label: "Demo workspace" },
  { href: "/control/audit", label: "Audit log" },
  { href: "/control/staff", label: "Staff" },
];

export class ControlRequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function controlRequest<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = init.method ?? "GET";
  const res = await fetch(`/platform${path}`, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "content-type": "application/json",
      ...(method !== "GET" ? { "x-control-request": "1" } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new ControlRequestError(res.status, String(body.error ?? `Request failed (${res.status})`));
  return body as T;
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
