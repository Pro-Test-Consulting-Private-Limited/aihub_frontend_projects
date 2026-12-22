"use client";

import { useEffect } from "react";
import { applyBranding, loadBranding } from "@/app/lib/branding";

/** Loads the branding of the workspace selected by the host and applies it to the page. */
export default function WorkspaceBranding() {
  useEffect(() => {
    let active = true;
    void loadBranding().then((branding) => {
      if (active) applyBranding(branding);
    });
    const onUpdated = () => {
      void loadBranding().then((branding) => applyBranding(branding));
    };
    window.addEventListener("aihub-branding-updated", onUpdated);
    return () => {
      active = false;
      window.removeEventListener("aihub-branding-updated", onUpdated);
    };
  }, []);
  return null;
}
