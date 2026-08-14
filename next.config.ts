import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next.js 16 uses Turbopack by default.
  // An empty turbopack config silences the "webpack config without turbopack config" warning.
  // pdfjs-dist is imported dynamically client-side only, so no canvas alias is needed.
  turbopack: {},
};

export default nextConfig;
