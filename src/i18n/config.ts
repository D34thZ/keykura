// Locale config. Thai is the default and lives at the bare URL (/, /games, ...);
// English lives under /en/... . The language is NEVER picked from the browser's Accept-Language header –
// readers switch with the button in the header.
export const LOCALES = ["th", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "th";

export function hasLocale(v: string): v is Locale {
  return (LOCALES as readonly string[]).includes(v);
}

/**
 * Public URL for `path` in language `lang`. Thai keeps the original URL, English gets an /en prefix.
 * `path` may carry a ?query and #hash. Absolute / hash-only / external hrefs are returned untouched.
 * localeHref("en", "/about") -> "/en/about", localeHref("en", "/") -> "/en", localeHref("th", "/pc") -> "/pc"
 */
export function localeHref(lang: Locale, path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  if (lang === DEFAULT_LOCALE) return path;
  const m = /^([^?#]*)(.*)$/.exec(path)!;
  const pathname = m[1] === "/" ? "" : m[1];
  return `/en${pathname}${m[2]}`;
}

/** Remove a leading /th or /en so the same page can be linked in the other language. */
export function stripLocale(pathname: string): string {
  const stripped = pathname.replace(/^\/(th|en)(?=\/|$)/, "");
  return stripped === "" ? "/" : stripped;
}
