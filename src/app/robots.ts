import type { MetadataRoute } from "next";
import { INDEXABLE, absoluteUrl } from "@/lib/site";

// Only the real keykura.com deployment (SITE_ENV=production) is crawlable. Previews (*.vercel.app, *.workers.dev)
// and local builds disallow everything, and the layout adds <meta name="robots" content="noindex">.
export default function robots(): MetadataRoute.Robots {
  if (!INDEXABLE) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/" }, sitemap: absoluteUrl("/sitemap.xml") };
}
