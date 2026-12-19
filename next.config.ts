import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.OPS_STANDALONE === "1" ? "standalone" : undefined,
  serverExternalPackages: ["pdf-parse", "@napi-rs/canvas"],
  devIndicators: false,
  allowedDevOrigins: process.env.CODEX_PREVIEW_HOST ? [process.env.CODEX_PREVIEW_HOST] : [],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};
export default nextConfig;
