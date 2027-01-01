import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const config: NextConfig = {
  poweredByHeader: false,
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  async redirects() {
    // روابط الإصدارات السابقة في الإشعارات والبريد
    return [
      { source: "/expenses", destination: "/money/expenses", permanent: false },
      { source: "/money", has: [{ type: "query", key: "tab" }], destination: "/money/dues", permanent: false },
      { source: "/money", has: [{ type: "query", key: "client" }], destination: "/money/dues", permanent: false },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // رابط العميل سر بذاته: لا يُرسل لأي موقع يفتحه منه، ولا يُفهرس
      { source: "/c/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};

export default config;
