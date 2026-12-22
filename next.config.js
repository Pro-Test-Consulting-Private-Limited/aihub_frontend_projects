/** @type {import('next').NextConfig} */
const path = require('path');

// The control panel image is built with CONTROL_BUILD=1 and served under /control on the production site.
const controlBuild = process.env.CONTROL_BUILD === "1";

const CONTROL_SECURITY_HEADERS = [
  {
    key: "Content-Security-Policy",
    value: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Frame-Options", value: "DENY" },
];

const nextConfig = {
  outputFileTracingRoot: path.join(__dirname),
  ...(controlBuild ? { basePath: "/control", compress: false } : {}),
  env: { NEXT_PUBLIC_CONTROL_BUILD: controlBuild ? "1" : "0" },
  async headers() {
    if (!controlBuild) return [];
    return [{ source: "/:path*", headers: CONTROL_SECURITY_HEADERS, basePath: false }];
  },
  async redirects() {
    return [
      {
        source: "/auth",
        destination: "/",
        permanent: false,
      },
      {
        source: "/pages",
        destination: "/home",
        permanent: false,
      },
      {
        source: "/pages/:path*",
        destination: "/:path*",
        permanent: false,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/home",
        destination: "/pages",
      },
      {
        source: "/workplace/:path*",
        destination: "/pages/workplace/:path*",
      },
      {
        source: "/domain",
        destination: "/pages/domain",
      },
      {
        source: "/projects/:path*",
        destination: "/pages/projects/:path*",
      },
      {
        source: "/metrics/:path*",
        destination: "/pages/metrics/:path*",
      },
      {
        source: "/resources",
        destination: "/pages/resources",
      },
      {
        source: "/app-atlas",
        destination: "/pages/app-atlas",
      },
      {
        source: "/integrations",
        destination: "/pages/integrations",
      },
      {
        source: "/billing-management/:path*",
        destination: "/pages/billing-management/:path*",
      },
      {
        source: "/settings",
        destination: "/pages/settings",
      },
      {
        source: "/settings/:path*",
        destination: "/pages/settings/:path*",
      },
      {
        source: "/setup",
        destination: "/pages/setup",
      },
      {
        source: "/help",
        destination: "/pages/help",
      },
      {
        source: "/customer-support",
        destination: "/pages/customer-support",
      },
      {
        source: "/updates",
        destination: "/pages/updates",
      },
      {
        source: "/share/:token",
        destination: "/pages/share/:token",
      },
    ];
  },
};

module.exports = nextConfig;