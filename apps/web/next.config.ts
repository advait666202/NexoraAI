import type { NextConfig } from "next";

/**
 * Local development only: where the FastAPI service runs (for example http://127.0.0.1:8000).
 * The client always calls the relative path /api/v1 (lib/api/client.ts). On Vercel the "api"
 * service answers that path; on a laptop nothing does, so when this is set, Next forwards
 * /api/* to the local API. Server-side only, never NEXT_PUBLIC_, and it holds an address, not a
 * secret. Rewrites are read when the app is built or the dev server starts, so set it before
 * `next dev` or `next build`. Leave it unset on Vercel. See docs/local-api.md.
 */
const apiOrigin = process.env.NEXORA_API_ORIGIN?.replace(/\/+$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    if (!apiOrigin) return [];
    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }];
  },
};

export default nextConfig;
