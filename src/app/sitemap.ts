import type { MetadataRoute } from "next";
import { CATALOG, gameHref } from "@/lib/catalog";
import { LOCALES, localeHref } from "@/i18n/config";
import { STATIC_PATHS, entryLastModified, staticLastModified } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site";

// Thai URLs have no /th prefix, English ones are /en/... ; every entry lists all languages (xhtml:link hreflang).
// ~ (7 + CATALOG) x 2 URLs is far below Google's 50,000-per-file limit. If the catalog ever grows past
// ~24,000 pages, split with generateSitemaps() (see node_modules/next/dist/docs/.../generate-sitemaps.md).
function entries(path: string, lastModified?: string): MetadataRoute.Sitemap {
  const languages = {
    ...Object.fromEntries(LOCALES.map((l) => [l, absoluteUrl(localeHref(l, path))])),
    "x-default": absoluteUrl(localeHref("th", path)),
  };
  return LOCALES.map((l) => ({
    url: absoluteUrl(localeHref(l, path)),
    ...(lastModified && { lastModified }),
    alternates: { languages },
  }));
}

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...STATIC_PATHS.flatMap((p) => entries(p, staticLastModified(p))),
    ...CATALOG.flatMap((e) => entries(gameHref(e.slug), entryLastModified(e))),
  ];
}
