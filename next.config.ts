import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        // Compatible with streamed React responses; script nonces require a separate CSP rollout.
        { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'" },
      ],
    }];
  },
  distDir: process.env.PLAYWRIGHT_TEST === "true" ? ".next-phase7" : ".next",
  serverExternalPackages: ["pdfjs-dist"],
  allowedDevOrigins: ["127.0.0.1"],
  // Keep diagnostics active while avoiding the idle badge intercepting mobile navigation clicks.
  devIndicators: false,
  logging: { incomingRequests: { ignore: [/\/auth\/callback/] } },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
