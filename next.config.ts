import type { NextConfig } from "next";

/**
 * HTTP Security Headers
 * Applied globally to all routes via the headers() API.
 * Mitigates clickjacking, MIME sniffing, XSS, HTTPS downgrade, and referrer leakage.
 */
const securityHeaders = [
  // Enforce HTTPS for 2 years, include subdomains, allow preload
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  // Prevent the page from being embedded in iframes (clickjacking)
  {
    key: "X-Frame-Options",
    value: "SAMEORIGIN",
  },
  // Block MIME type sniffing
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  // Limit referrer information sent with cross-origin requests
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  // Disable access to sensitive browser hardware APIs not used by this app
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  // Content Security Policy
  // - 'unsafe-inline' and 'unsafe-eval' are required by Next.js + Turbopack in dev/prod
  // - blob: is required for PDF.js to render documents and for local file blobs
  // - data: is required for canvas-confetti and image exports
  // - fonts.googleapis.com / fonts.gstatic.com for Google Fonts
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      // 'unsafe-eval' is only required by the dev server (HMR / Turbopack)
      process.env.NODE_ENV === "production"
        ? "script-src 'self' 'unsafe-inline'"
        : "script-src 'self' 'unsafe-eval' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob:",
      "connect-src 'self'",
      // <embed src="blob:…"> previews non-PDF documents; without these the
      // fallback to default-src 'self' blocks every blob document in production.
      "object-src 'self' blob:",
      "frame-src 'self' blob:",
      // 'self' is the offline service worker (/sw.js); blob: is PDF.js's worker.
      "worker-src 'self' blob:",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  // Next.js 16 uses Turbopack by default.
  turbopack: {},

  async headers() {
    return [
      {
        // Apply security headers to every route
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
