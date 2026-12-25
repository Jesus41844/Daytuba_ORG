import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  turbopack: {},
  output: process.env.VERCEL ? undefined : "standalone",
  // La foto de perfil (hasta 4 MB) viaja en una server action; el default es 1 MB.
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  outputFileTracingIncludes: {
    "/dashboard/schedule": [
      "./node_modules/pdfjs-dist/**/*",
      "./scripts/parse-schedule-pdf.cjs",
    ],
  },
};

export default nextConfig;
