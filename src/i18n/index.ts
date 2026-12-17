import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { th } from "./dictionaries/th";
import { en } from "./dictionaries/en";
import { hasLocale, localeHref, type Locale } from "./config";

import type { Dictionary as Dict } from "./dictionaries/th";
export type Dictionary = Dict;

/** A dictionary section without its function members, i.e. safe to pass from a server page to a client component. */
export type Plain<T> = { [K in keyof T as T[K] extends (...a: never[]) => unknown ? never : K]: T[K] };
export function plain<T extends object>(section: T): Plain<T> {
  return Object.fromEntries(Object.entries(section).filter(([, v]) => typeof v !== "function")) as Plain<T>;
}
export { LOCALES, DEFAULT_LOCALE, hasLocale, localeHref, stripLocale, type Locale } from "./config";
export { formatDate, fill } from "./format";

const dictionaries = { th, en } as const;

/** Sync on purpose: both dictionaries are tiny and only used from server components (plus a few props to client ones). */
export function getDictionary(lang: Locale) {
  return dictionaries[lang];
}

/** canonical (this language) + hreflang th / en / x-default (= Thai) for a page at `path` (Thai-style path, e.g. "/about"). */
export function alternatesFor(lang: Locale, path: string): NonNullable<Metadata["alternates"]> {
  return {
    canonical: localeHref(lang, path),
    languages: {
      th: localeHref("th", path),
      en: localeHref("en", path),
      "x-default": localeHref("th", path),
    },
  };
}

/** Resolve the `lang` route param; anything but th/en is a 404. */
export async function langOf(params: Promise<{ lang: string }>): Promise<Locale> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return lang;
}

/**
 * Full openGraph block (a page-level `openGraph` replaces the layout's whole object, so siteName/locale must be repeated).
 * The share image is a static PNG pre-rendered by scripts/generate-og.mjs into public/og (Thai: /og/<name>.png, English: /en/og/<name>.png).
 * `imageName` defaults to the page path ("/" -> home, "/pc" -> pc, "/games/x" -> games/x); pass another card name where a page shares one.
 */
export function openGraphFor(lang: Locale, path: string, title?: string, imageName?: string): NonNullable<Metadata["openGraph"]> {
  return {
    type: "website",
    siteName: "Keykura",
    locale: dictionaries[lang].meta.ogLocale,
    url: localeHref(lang, path),
    ...(title && { title }),
    images: [{ url: localeHref(lang, `/og/${imageName ?? (path === "/" ? "home" : path.slice(1))}.png`), width: 1200, height: 630, alt: "Keykura" }],
  };
}
