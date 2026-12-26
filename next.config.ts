import type { NextConfig } from "next";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);

// Turbopack resolves bare `tailwindcss` from the wrong directory when the project path contains a space.
const tailwindCssStylesheet = path.join(
  path.dirname(require.resolve("tailwindcss/package.json")),
  "index.css",
);

const nextConfig: NextConfig = {
  reactCompiler: true,
  poweredByHeader: false,
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  async redirects() {
    return [{ source: "/admin/:path*", destination: "/app", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  turbopack: {
    root: import.meta.dirname,
    resolveAlias: {
      tailwindcss: tailwindCssStylesheet,
    },
  },
};

export default nextConfig;
