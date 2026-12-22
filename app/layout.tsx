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
import WorkspaceBranding from "./components/workspace-branding";
export const dynamic = "force-dynamic";

async function workspaceForRequest() {
  try {
    const host = (await headers()).get("host") ?? "";
    return await resolveHostWorkspace(rawPool, host);
  } catch {
    return null;
  }
}

async function productNameFor(workspaceId: string | undefined): Promise<string> {
  if (!workspaceId) return "AI Accelerators";
  try {
    const { rows } = await rawPool.query("select product_name from platform.workspace_branding where workspace_id = $1", [workspaceId]);
    return String(rows[0]?.product_name || "AI Accelerators");
  } catch {
    return "AI Accelerators";
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const workspace = await workspaceForRequest();
  const productName = await productNameFor(workspace?.id);
  const config = {
    ...runtimeConfigFromEnv(),
    workspace: workspace ? { id: workspace.id, slug: workspace.slug, name: workspace.name } : null,
    productName,
  };
  return (
    <html lang="en" suppressHydrationWarning>
      <title>{productName}</title>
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
            <WorkspaceBranding />
            <ToastProvider />
            {children}
          </ThemeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
