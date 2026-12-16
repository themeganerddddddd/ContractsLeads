import type { NextConfig } from "next";
import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

if (!process.env.VERCEL) {
  config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });
}

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  turbopack: { root: path.resolve(process.cwd(), "..") },
  async headers() {
    const noindex = [{ key: "X-Robots-Tag", value: "noindex, follow" }];
    return [
      {
        source: "/:path(admin|account|sign-in|saved-searches|tracked-companies|alerts|workspace|support)/:rest*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/:path(sign-up|forgot-password|reset-password|verify-email|magic-link|account/confirm)",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      ...["q", "state", "country", "county", "city", "industry", "agency", "page", "tab", "mode", "market", "sort", "checkout", "checkoutPlan"].map((key) => ({
        source: "/:path(companies|contracts|locations|predicted-expansion|predicted-contraction|attraction|movements|business-change|pricing)",
        has: [{ type: "query" as const, key }],
        headers: noindex,
      })),
    ];
  },
  experimental: {
    serverActions: { bodySizeLimit: "1mb" },
  },
};

export default nextConfig;
