import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Every page is prerendered at build time and the site is redeployed on each merge (data and prices included),
// so there is no runtime revalidation: the incremental cache can live in Workers static assets (free, no R2 needed).
//
// To move to R2 later (owner must enable R2 in the Cloudflare dashboard first):
//   import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
//   import { withRegionalCache } from "@opennextjs/cloudflare/overrides/incremental-cache/regional-cache";
//   incrementalCache: withRegionalCache(r2IncrementalCache, { mode: "long-lived" }),
// and add the `r2_buckets` binding NEXT_INC_CACHE_R2_BUCKET -> keykura-cache back to wrangler.jsonc.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});
