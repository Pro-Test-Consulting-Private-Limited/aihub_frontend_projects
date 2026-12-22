"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { platformRequest } from "@/app/lib/platform-session";

/** Loads data from platform-api and exposes a reload function. */
export function usePlatformData<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(path));

  const reload = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      setData(await platformRequest<T>(path));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    const timer = setTimeout(() => void reload(), 0);
    return () => clearTimeout(timer);
  }, [reload]);

  return { data, error, loading, reload, setData };
}

/** Runs a change and reports the result with the existing toast notifications. */
export async function runAction(fn: () => Promise<unknown>, success?: string): Promise<boolean> {
  try {
    await fn();
    if (success) toast.success(success);
    return true;
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Something went wrong");
    return false;
  }
}

export function LoadState({ loading, error }: { loading: boolean; error: string | null }) {
  if (error) return <div className="aihub-error">{error}</div>;
  if (loading) return <div className="aihub-empty">Loading...</div>;
  return null;
}

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "-";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export type Role = {
  id: string;
  key: string;
  name: string;
  built_in: boolean;
  copied_from: string | null;
  workspace_id: string | null;
  permissions: string[];
};

export type WorkspaceInfo = {
  id: string;
  slug: string;
  name: string;
  status: string;
  installType: string;
  me: { id: string; email: string; name: string; grants: { permission: string; scope: string; projectId?: string | null }[] };
  entitlements: string[];
};
