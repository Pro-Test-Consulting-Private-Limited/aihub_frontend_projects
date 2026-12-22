"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import AuthenticationLayout from "./auth/layout";
import Login from "./auth/page";
import { getRuntimeConfig } from "./lib/runtime-config";

export default function RootLogin() {
  const router = useRouter();
  const control = getRuntimeConfig().mode === "control";
  useEffect(() => {
    if (control) router.replace("/control");
  }, [control, router]);
  if (control) return null;
  return (
    <AuthenticationLayout>
      <Login />
    </AuthenticationLayout>
  );
}
