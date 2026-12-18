// Xbox games from the Thai Microsoft Store (src/data/msstore-th/xbox-games.json, written by `npm run import:msstore-th`).
// Client-safe (no fs): the list page filters in the browser. The daily price history lives in xbox-history.ts (server only).
import raw from "@/data/msstore-th/xbox-games.json";
import { normalize } from "./normalize";
import { formatBaht } from "./money";
import { parseImage, type GameImage } from "./cover";

export { formatBaht };

export type XboxPrice =
  | { kind: "free" }
  | { kind: "paid"; amount: number; regular: number | null; discountPercent: number | null; saleEndsAt: string | null };

export type XboxGame = {
  slug: string;
  productId: string;
  title: string;
  publisher: string | null;
  developer: string | null;
  releaseDate: string | null; // YYYY-MM-DD
  platforms: string[];
  thai: { interface: boolean | null; audio: boolean | null; subtitles: boolean | null; languagesRaw: string | null };
  price: XboxPrice | null;
  gamePass: string[]; // plan names as the store page words them, or "pass:<id>" when only the id is known
  rating: { stars: number | null; count: number | null }; // Thai-store reviews only
  firstParty: boolean;
  lists: { topPaidRank: number | null; mostPlayedRank: number | null; onDealsList: boolean };
  status: string;
  note: string | null;
  image: GameImage | null; // poster / box art (allowlisted hotlink)
  sourceUrl: string;
  checkedAt: string;
  priceCheckedAt?: string;
};

export const XBOX_GAMES = (raw as unknown as (Omit<XboxGame, "image"> & { image?: unknown })[]).map((g): XboxGame => ({ ...g, image: parseImage(g.image) }));

/** Date shown next to a price: when the price was last fetched, else the general check date. */
export function priceDate(g: XboxGame): string {
  return g.priceCheckedAt ?? g.checkedAt;
}
export const XBOX_CHECKED_AT = XBOX_GAMES.map((g) => g.checkedAt).sort().at(-1) ?? "";
export const XBOX_PRICE_CHECKED_AT = XBOX_GAMES.map(priceDate).sort().at(-1) ?? "";
export const XBOX_STORE_URL = "https://www.xbox.com/th-TH/games/all-games";

// ---------------------------------------------------------------- editions

/**
 * Edition words that are cut off the END of a title to find the base game. Only these eight, nothing fuzzy
 * ("Pro Edition", "Vice City Edition", "2026 Edition" … stay separate games). An optional " - " / ": " before the word goes too.
 */
const EDITION_SUFFIX = /\s*(?:[-–—:]\s*)?(?:Standard|Premium|Deluxe|Digital Deluxe|Ultimate|Vault|Complete|Royal) Edition\s*$/i;

/** Base-game title: the title without one trailing edition word. */
export function baseTitle(title: string): string {
  const base = title.replace(EDITION_SUFFIX, "").trim();
  return base || title;
}
/** Group key: base title, matched exactly after normalisation (lowercase, no ™®©, no accents). */
export const groupKey = (title: string) => normalize(baseTitle(title));

/** What an edition is called on a card: the part of the title after the base name ("Premium Edition"), or null for the base itself. */
export function editionLabel(g: XboxGame): string | null {
  const base = baseTitle(g.title);
  if (base === g.title) return null;
  return g.title.slice(base.length).replace(/^\s*[-–—:]?\s*/, "").trim() || null;
}

/** THB amount to compare/sort by: 0 = free, null = no price. */
export function baht(g: XboxGame): number | null {
  return !g.price ? null : g.price.kind === "free" ? 0 : g.price.amount;
}

export function isOnSale(g: XboxGame): boolean {
  return g.price?.kind === "paid" && g.price.regular !== null && g.price.regular > g.price.amount;
}

export type XboxGroup = {
  key: string;
  /** Title shown on the card: the base game's own title if it is in the data, else the title without the edition word. */
  title: string;
  /** The edition whose price is the main one: cheapest with a price (free counts as 0), else the base title's entry, else the first. */
  main: XboxGame;
  /** Every entry of the game (main included), cheapest first, unpriced last. */
  members: XboxGame[];
  /** Best (lowest) popularity rank among the members – for "popular" sorting. */
  bestRank: number;
};

const rankOf = (g: XboxGame) => Math.min(g.lists.topPaidRank ?? Infinity, g.lists.mostPlayedRank ?? Infinity);

export function groupGames(games: XboxGame[]): XboxGroup[] {
  const by = new Map<string, XboxGame[]>();
  for (const g of games) by.set(groupKey(g.title), [...(by.get(groupKey(g.title)) ?? []), g]);
  const out: XboxGroup[] = [];
  for (const [key, list] of by) {
    const members = [...list].sort((a, b) => (baht(a) ?? Infinity) - (baht(b) ?? Infinity) || rankOf(a) - rankOf(b) || a.title.localeCompare(b.title));
    const baseOwn = list.find((g) => editionLabel(g) === null);
    const main = baht(members[0]) !== null ? members[0] : (baseOwn ?? members[0]);
    out.push({ key, title: baseOwn?.title ?? baseTitle(main.title), main, members, bestRank: Math.min(...list.map(rankOf)) });
  }
  return out;
}

export const XBOX_GROUPS: XboxGroup[] = groupGames(XBOX_GAMES);
const BY_SLUG = new Map<string, XboxGroup>();
for (const g of XBOX_GROUPS) for (const m of g.members) BY_SLUG.set(m.slug, g);

/** The group a game page belongs to (every slug has one). */
export function groupForXboxSlug(slug: string): XboxGroup | null {
  return BY_SLUG.get(slug) ?? null;
}
/** The other editions of the same game (empty when it has none). */
export function otherEditions(g: XboxGame): XboxGame[] {
  return (BY_SLUG.get(g.slug)?.members ?? []).filter((m) => m.slug !== g.slug);
}

// ---------------------------------------------------------------- filters / badges

export type XboxSort = "popular" | "price" | "az";
export function parseXboxSort(v: string | null): XboxSort {
  return v === "price" || v === "az" ? v : "popular";
}

export const hasGamePass = (g: XboxGame) => g.gamePass.length > 0;
/** Plan names worth showing; an id-only entry ("pass:<id>") has no name, so it shows just "Game Pass". */
export function gamePassPlans(g: XboxGame): string[] {
  return g.gamePass.filter((n) => !n.startsWith("pass:"));
}
/** Any Thai at all (screen, voice or subtitles) is confirmed in the store's language table. */
export const hasThai = (g: XboxGame) => g.thai.interface === true || g.thai.audio === true || g.thai.subtitles === true;

export type XboxFilters = { gamepass: boolean; sale: boolean; first: boolean; thai: boolean; sort: XboxSort; q?: string };

/** Filters look at the edition shown on the card (the group's main one), so what you filter by is what you see. */
export function filterXbox(groups: XboxGroup[], f: XboxFilters): XboxGroup[] {
  const needle = normalize(f.q ?? "");
  const byName = (a: XboxGroup, b: XboxGroup) => a.title.localeCompare(b.title, "th", { sensitivity: "base" });
  const price = (x: XboxGroup) => baht(x.main) ?? Number.POSITIVE_INFINITY;
  return groups
    .filter((x) => {
      const g = x.main;
      if (f.gamepass && !hasGamePass(g)) return false;
      if (f.sale && !isOnSale(g)) return false;
      if (f.first && !g.firstParty) return false;
      if (f.thai && !hasThai(g)) return false;
      return !needle || x.members.some((m) => normalize(m.title).includes(needle));
    })
    .sort((a, b) => (f.sort === "az" ? byName(a, b) : f.sort === "price" ? price(a) - price(b) || byName(a, b) : a.bestRank - b.bestRank || byName(a, b)));
}

export type XboxThaiKey = "interface" | "audio" | "subtitles" | "none" | "unknown";
/** Best Thai statement we can make: screen > voice > subtitles; "none" only when the language table exists and has no Thai. */
export function xboxThaiBadge(g: XboxGame): { key: XboxThaiKey; ok: boolean } {
  if (g.thai.interface === true) return { key: "interface", ok: true };
  if (g.thai.audio === true) return { key: "audio", ok: true };
  if (g.thai.subtitles === true) return { key: "subtitles", ok: true };
  if (g.thai.interface === null && g.thai.audio === null && g.thai.subtitles === null) return { key: "unknown", ok: false };
  return { key: "none", ok: false };
}

export function xboxPublisher(g: XboxGame): string {
  return g.publisher ?? g.developer ?? "";
}

/** Last sale day (Asia/Bangkok, YYYY-MM-DD) from the store's UTC end time; null when the store gave none. */
export function saleEndDay(g: XboxGame): string | null {
  if (g.price?.kind !== "paid" || !g.price.saleEndsAt) return null;
  const t = Date.parse(g.price.saleEndsAt);
  return Number.isNaN(t) ? null : new Date(t + 7 * 3_600_000).toISOString().slice(0, 10);
}
