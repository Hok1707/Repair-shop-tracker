import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

const privateHeaders = [{ key: "Cache-Control", value: "private, no-store" }];
const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) },
  async headers() {
    return [
      { source: "/:path*", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "DENY" }] },
      { source: "/staff/:path*", headers: privateHeaders },
      { source: "/admin/:path*", headers: [...privateHeaders, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/track/:path*", headers: [...privateHeaders, { key: "Referrer-Policy", value: "no-referrer" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/auth/:path*", headers: [...privateHeaders, { key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};

export default config;
