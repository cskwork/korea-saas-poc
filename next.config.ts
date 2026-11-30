import type { NextConfig } from "next";
import { MODULE_SLUGS, isModuleOpen, legacyDemoPath, legacyFolder } from "./src/pocs/slugs";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    // 'unsafe-inline' scripts: Next.js inline bootstrap without nonces. 'wasm-unsafe-eval' + blob:
    // let the 글품 browser demo compile PGlite's WASM and run it in a worker.
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self' data: blob:",
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
  },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Lets several dev servers share one checkout (e.g. NEXT_DIST_DIR=.next-alt next dev -p 3001).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // PGlite ships WASM + data files that must stay on disk next to the package.
  serverExternalPackages: ["@electric-sql/pglite"],
  // Read from disk at runtime: SQL migrations (PGlite boots by migrating) and the OG image fonts.
  outputFileTracingIncludes: {
    "/**": [
      "./drizzle/**/*",
      "./node_modules/pretendard/dist/public/static/Pretendard-Bold.otf",
      "./node_modules/pretendard/dist/public/static/Pretendard-ExtraBold.otf",
    ],
  },
  images: { formats: ["image/avif", "image/webp"] },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    // 글품 runs as a browser demo: its pages are served by /geulpum-demo, whose data lives in the
    // visitor's browser (PGlite in IndexedDB), so the server never seeds a database for a visitor.
    // beforeFiles, because the server pages under src/app/ai-content-agency would otherwise win.
    // Escape hatch: GEULPUM_BROWSER_DEMO=off serves those original server pages again.
    if (process.env.GEULPUM_BROWSER_DEMO === "off") return [];
    return {
      beforeFiles: [{ source: "/ai-content-agency/:path*", destination: "/geulpum-demo/:path*" }],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    // The POCs used to be static folders under /pocs/NN-<slug>/. Shipped modules take over
    // their old URLs; a module still being rebuilt keeps serving its static demo from public/pocs.
    return [
      { source: "/pocs", destination: "/", permanent: false },
      { source: "/pocs/index.html", destination: "/", permanent: false },
      ...MODULE_SLUGS.map((slug) =>
        isModuleOpen(slug)
          ? { source: `/pocs/${legacyFolder(slug)}/:path*`, destination: `/${slug}`, permanent: true }
          : { source: `/pocs/${legacyFolder(slug)}`, destination: legacyDemoPath(slug), permanent: false },
      ),
    ];
  },
};

export default nextConfig;
