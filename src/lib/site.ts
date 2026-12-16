// One place for the public site URL and the "may search engines index this deployment?" switch.
//
// NEXT_PUBLIC_SITE_URL – origin used for metadataBase, canonical, hreflang, JSON-LD and the sitemap.
// SITE_ENV=production  – set ONLY on the real keykura.com deployment. Anything else (previews on
//                        *.vercel.app / *.workers.dev, local builds, a forgotten variable) is noindex
//                        and robots.txt says `Disallow: /`, so Google never stores duplicate preview URLs.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://keykura.com").replace(/\/+$/, "");
export const INDEXABLE = process.env.SITE_ENV === "production";

/** Absolute URL for a public path ("/en/games" -> "https://keykura.com/en/games"). */
export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path === "/" ? "" : path}`;
}
