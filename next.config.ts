import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  turbopack: {},
  output: process.env.VERCEL ? undefined : "standalone",
  // La foto de perfil (hasta 4 MB) viaja en una server action; el default es 1 MB.
  experimental: {
    serverActions: { bodySizeLimit: "5mb" },
    // Volver a una página reciente es instantáneo. Los cambios propios la
    // renuevan al momento; los de otra persona tardan como mucho esto.
    staleTimes: { dynamic: 30, static: 60 },
  },
  outputFileTracingIncludes: {
    "/dashboard/schedule": [
      "./node_modules/pdfjs-dist/**/*",
      "./scripts/parse-schedule-pdf.cjs",
    ],
  },
};

export default nextConfig;
