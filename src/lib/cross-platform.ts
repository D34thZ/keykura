import linksRaw from "@/data/cross-platform-links.json";
import { GAMES, normalize } from "@/lib/games";
import { PS5_GAMES, psPrice, sonyDisc } from "@/lib/ps5";
import { PC_GAMES, priceDate } from "@/lib/pc";
import { XBOX_GAMES, baht as xboxBaht, priceDate as xboxPriceDate } from "@/lib/xbox";
import type { ThPrice } from "@/lib/editions";
import { ntThai } from "@/lib/nintendo-lang";
import { fill } from "@/i18n/format";

export type PlatformKey = "switch2" | "ps5" | "pc" | "xbox";
export const PLATFORM_ORDER: PlatformKey[] = ["switch2", "ps5", "pc", "xbox"];

/** Same game on one platform, with only values that exist in our data (null = "ยังไม่ยืนยัน"). */
export type PlatformEntry = {
  platform: PlatformKey;
  slug: string;
  title: string;
  /** Download price in THB: 0 = free, null = not confirmed. Never converted from another currency. */
  baht: number | null;
  /** YYYY-MM-DD (or full timestamp) the price was fetched; null when no price. */
  priceDate: string | null;
  /** Store the price comes from; null when no price. */
  store: "eshop" | "psstore" | "steam" | "msstore" | null;
  thai: { text: boolean | null; voice: boolean | null };
  /** Switch 2 only: the Nintendo TH catalogue lists Thai without saying text or voice (true / false / null = not confirmed). */
  thaiAny?: boolean | null;
  /** "cartridge" = Nintendo TH lists a cartridge (type NOT verified); "disc" = Sony Thailand sells a disc (pending). */
  physical: "cartridge" | "disc" | null;
  digital: boolean | null;
};

export type CrossGroup = {
  /** normalized title key (or "manual:<slug>") */
  key: string;
  title: string;
  entries: PlatformEntry[]; // in PLATFORM_ORDER
  note: string | null;
  manual: boolean;
};

/**
 * Normalised title used for matching: lowercase, no ™®©, no accents, and a trailing platform word removed
 * ("Apex Legends PS5", "Game (PS5)", "Game - PC"). "Nintendo Switch 2 Edition" is NOT stripped: an Edition
 * is a different product from the regular Switch 2 game. Matching is exact on this string – never fuzzy.
 */
export function crossKey(title: string): string {
  return normalize(title)
    .replace(/\s*[(\[]?\s*(?:ps5|ps4\s*(?:&|\/|and)\s*ps5|playstation\s*5|playstation®?\s*5)\s*[)\]]?\s*$/i, "")
    .replace(/\s*[(\[]\s*(?:pc|steam|nintendo switch 2|switch 2)\s*[)\]]\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function fromThPrice(p: ThPrice | null | undefined): number | null {
  return !p ? null : p.kind === "free" ? 0 : p.amount;
}

function switch2Entry(slug: string): PlatformEntry | null {
  const g = GAMES.find((x) => x.slug === slug);
  if (!g) return null;
  const baht = fromThPrice(g.thPrice);
  return {
    platform: "switch2",
    slug: g.slug,
    title: g.title,
    baht,
    priceDate: baht != null ? g.thPriceDate : null,
    store: baht != null ? "eshop" : null,
    thai: { text: null, voice: null }, // Nintendo TH catalogue does not split text / voice
    thaiAny: ntThai(g.slug),
    physical: g.formats.includes("cartridge") ? "cartridge" : null,
    digital: g.formats.includes("digital") ? true : null,
  };
}
function ps5Entry(slug: string): PlatformEntry | null {
  const g = PS5_GAMES.find((x) => x.slug === slug);
  if (!g) return null;
  const pr = psPrice(g.slug);
  const baht = fromThPrice(pr?.main?.price);
  return {
    platform: "ps5",
    slug: g.slug,
    title: g.title,
    baht,
    priceDate: baht != null && pr ? pr.priceDate : null,
    store: baht != null ? "psstore" : null,
    thai: { text: g.thai.text, voice: g.thai.voice },
    physical: sonyDisc(g.slug) ? "disc" : null,
    digital: baht != null ? true : null,
  };
}
function pcEntry(slug: string): PlatformEntry | null {
  const g = PC_GAMES.find((x) => x.slug === slug);
  if (!g) return null;
  const baht = !g.price ? null : g.price.free ? 0 : g.price.currency === "THB" ? g.price.final : null;
  return {
    platform: "pc",
    slug: g.slug,
    title: g.title,
    baht,
    priceDate: baht != null ? priceDate(g) : null,
    store: baht != null ? "steam" : null,
    thai: { text: g.thai.interface, voice: g.thai.audio },
    physical: null,
    digital: true,
  };
}
function xboxEntry(slug: string): PlatformEntry | null {
  const g = XBOX_GAMES.find((x) => x.slug === slug);
  if (!g) return null;
  const baht = xboxBaht(g);
  // Thai text = screen language; voice = audio. Subtitles are not part of the table (unknown stays unknown).
  return {
    platform: "xbox",
    slug: g.slug,
    title: g.title,
    baht,
    priceDate: baht != null ? xboxPriceDate(g) : null,
    store: baht != null ? "msstore" : null,
    thai: { text: g.thai.interface, voice: g.thai.audio },
    physical: null, // Xbox discs in Thailand: not verified
    digital: true,
  };
}
const BUILD: Record<PlatformKey, (slug: string) => PlatformEntry | null> = { switch2: switch2Entry, ps5: ps5Entry, pc: pcEntry, xbox: xboxEntry };

/** Key -> slugs per platform; a key that appears twice on one platform is ambiguous and is never grouped. */
function indexBy(items: { slug: string; title: string }[]): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const it of items) {
    const k = crossKey(it.title);
    if (!k) continue;
    m.set(k, [...(m.get(k) ?? []), it.slug]);
  }
  return m;
}

type ManualLink = { slugs: string[]; note?: string };

function build(): CrossGroup[] {
  const idx: Record<PlatformKey, Map<string, string[]>> = {
    switch2: indexBy(GAMES),
    ps5: indexBy(PS5_GAMES),
    pc: indexBy(PC_GAMES),
    xbox: indexBy(XBOX_GAMES),
  };
  const keys = new Set<string>([...idx.switch2.keys(), ...idx.ps5.keys(), ...idx.pc.keys(), ...idx.xbox.keys()]);
  const groups: CrossGroup[] = [];
  const used = new Set<string>();

  // manual overrides first; they take priority and their slugs are not re-grouped automatically
  for (const link of linksRaw as ManualLink[]) {
    const entries = link.slugs
      .map((slug) => PLATFORM_ORDER.map((p) => BUILD[p](slug)).find((e) => e !== null) ?? null)
      .filter((e): e is PlatformEntry => e !== null);
    if (new Set(entries.map((e) => e.platform)).size < 2 || new Set(entries.map((e) => e.platform)).size !== entries.length) continue;
    entries.sort((a, b) => PLATFORM_ORDER.indexOf(a.platform) - PLATFORM_ORDER.indexOf(b.platform));
    entries.forEach((e) => used.add(e.slug));
    groups.push({ key: `manual:${entries[0].slug}`, title: entries[0].title, entries, note: link.note ?? null, manual: true });
  }

  for (const key of [...keys].sort()) {
    const entries: PlatformEntry[] = [];
    for (const p of PLATFORM_ORDER) {
      const slugs = idx[p].get(key);
      if (slugs?.length !== 1 || used.has(slugs[0])) continue;
      const e = BUILD[p](slugs[0]);
      if (e) entries.push(e);
    }
    if (entries.length < 2) continue;
    groups.push({ key, title: entries[0].title, entries, note: null, manual: false });
  }
  return groups.sort((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base" }));
}

export const CROSS_GROUPS: CrossGroup[] = build();
const BY_SLUG = new Map<string, CrossGroup>();
for (const g of CROSS_GROUPS) for (const e of g.entries) BY_SLUG.set(e.slug, g);

export function groupForSlug(slug: string): CrossGroup | null {
  return BY_SLUG.get(slug) ?? null;
}

/** Slugs of the cheapest entries, only when ≥ 2 platforms have a real price and they are not all equal. */
export function cheapestSlugs(g: CrossGroup): Set<string> {
  const priced = g.entries.filter((e) => e.baht != null);
  if (priced.length < 2) return new Set();
  const min = Math.min(...priced.map((e) => e.baht!));
  if (priced.every((e) => e.baht === min)) return new Set();
  return new Set(priced.filter((e) => e.baht === min).map((e) => e.slug));
}

/** Other platforms this slug's game is also found on (empty when it has no group). */
export function otherPlatforms(slug: string): PlatformKey[] {
  const g = BY_SLUG.get(slug);
  if (!g) return [];
  return g.entries.filter((e) => e.slug !== slug).map((e) => e.platform);
}

/** slug -> other platforms, for every game on `platform` that has a group. Serializable, so server pages can pass it to client lists. */
export function crossMap(platform: PlatformKey): Record<string, PlatformKey[]> {
  const out: Record<string, PlatformKey[]> = {};
  for (const g of CROSS_GROUPS) {
    const mine = g.entries.find((e) => e.platform === platform);
    if (mine) out[mine.slug] = g.entries.filter((e) => e !== mine).map((e) => e.platform);
  }
  return out;
}

/** slug -> ready-to-show badge text ("มีบน PS5 / PC") for every game on `platform` that has a group. Plain strings, safe to pass to client lists. */
export function crossLabelMap(platform: PlatformKey, t: { badge: string; shortPlatforms: Record<PlatformKey, string> }): Record<string, string> {
  return Object.fromEntries(
    Object.entries(crossMap(platform)).map(([slug, others]) => [slug, fill(t.badge, { platforms: others.map((p) => t.shortPlatforms[p]).join(" / ") })]),
  );
}
