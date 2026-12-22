import "./globals.css";
import "./auth/style.scss";
import { headers } from "next/headers";
import { dm_sans } from "./config/fonts";
import ToastProvider from "./lib/toastify";
import AuthProvider from "./lib/provider";
import ThemeProvider from "./lib/theme-provider";
import { runtimeConfigFromEnv, serializeRuntimeConfig } from "./lib/runtime-config";
import { rawPool } from "./lib/db";
import { resolveHostWorkspace } from "./lib/workspace-context";

export const dynamic = "force-dynamic";

async function workspaceForRequest() {
  try {
    const host = (await headers()).get("host") ?? "";
    return await resolveHostWorkspace(rawPool, host);
  } catch {
    return null;
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const workspace = await workspaceForRequest();
  const config = {
    ...runtimeConfigFromEnv(),
    workspace: workspace ? { id: workspace.id, slug: workspace.slug, name: workspace.name } : null,
  };
  return (
    <html lang="en" suppressHydrationWarning>
      <title>AI Accelerators - ProTest</title>
      <head>
        {/* Runtime configuration from /config.json values, available before application scripts run. */}
        <script
          id="app-runtime-config"
          dangerouslySetInnerHTML={{ __html: `window.__APP_CONFIG__=${serializeRuntimeConfig(config)};` }}
        />
      </head>
      <body
        suppressHydrationWarning
        className={`${dm_sans.className} antialiased`}
      >
        <AuthProvider>
          <ThemeProvider>
            <ToastProvider />
            {children}
          </ThemeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
