import type { NextConfig } from "next";

// STATIC_EXPORT=1 builds a plain static copy (for quick previews).
// Cache Components / Partial Prefetching are not supported with static export, so they are off in that mode.
const isStatic = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = isStatic
  ? { output: "export", trailingSlash: true, images: { unoptimized: true } }
  : { cacheComponents: true, partialPrefetching: true, experimental: { globalNotFound: true } };

export default nextConfig;
