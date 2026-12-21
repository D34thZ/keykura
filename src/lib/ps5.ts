import raw from "@/data/playstation-th/ps5-games.json";
import storeRaw from "@/data/psstore-th/games.json";
import sonyRaw from "@/data/sony-store-th/discs.json";
import { normalize } from "@/lib/games";
import type { ThPrice } from "@/lib/editions";
import { parseImage, type GameImage } from "@/lib/cover";

/** One edition on the PlayStation Store Thailand (THB, digital). `price` is null when the store shows none. */
export type PsEdition = { name: string; productId: string; platforms: string[]; price: ThPrice | null; psPlus: string[]; image?: unknown /* cover, validated with parseImage */ };
export type PsStoreRecord = {
  slug: string;
  sourceUrl: string;
  checkedAt: string;
  priceCheckedAt?: string;
  conceptId: string | null;
  image?: unknown; // cover of the main edition (validated with parseImage before use)
  editions: PsEdition[];
  addons?: PsEdition[]; // optional add-on packs (own product pages) – never part of the game's price
  onlinePsPlusRequired?: boolean; // from the store's own text
  status: string;
  note: string | null;
};
export type SonyDisc = {
  url: string;
  productName: string;
  modelCode: string | null;
  format: string;
  price: { amount: number; currency: string; note: string | null } | null;
  soldOut: boolean | null;
  matchedSlug: string | null;
  status: string;
  note: string | null;
  checkedAt: string;
};
/** What the site shows for a game's PS Store price. `main` is null when we have no confirmed price (never guessed). */
export type PsPrice = {
  main: PsEdition | null; // editions[0], only with a price and status ok
  others: PsEdition[]; // the remaining editions that carry a price
  psPlus: string[]; // tiers of the main edition
  status: string;
  note: string | null;
  priceDate: string; // priceCheckedAt ?? checkedAt
  conceptId: string | null;
  storeUrl: string | null;
  addons: PsAddon[]; // shown only in the add-ons section; never in offers, sorting or sale badges
  onlinePsPlusRequired: boolean;
};
export type PsAddon = PsEdition & { cover: GameImage | null; url: string };

export type Ps5Game = {
  slug: string;
  title: string;
  productName: string;
  thaiVersion: boolean;
  platforms: string[];
  publisher: string;
  releaseDate: string; // YYYY-MM-DD
  thai: { text: boolean | null; voice: boolean | null };
  languagesRaw: string | null;
  sourceUrl: string;
  checkedAt: string;
  image: GameImage | null; // PlayStation Store cover (allowlisted hotlink)
};

const PS_IMAGES = new Map((storeRaw as unknown as PsStoreRecord[]).map((r) => [r.slug, parseImage(r.image)]));
export const PS5_GAMES = (raw as unknown as Omit<Ps5Game, "image">[]).map((g): Ps5Game => ({ ...g, image: PS_IMAGES.get(g.slug) ?? null }));
export const PS_STORE_URL = "https://store.playstation.com/th-th/";
export const SONY_STORE_URL = "https://store.sony.co.th/";

const STORE = new Map((storeRaw as unknown as PsStoreRecord[]).map((r) => [r.slug, r]));
const DISCS = (sonyRaw as unknown as SonyDisc[]).filter((d) => d.matchedSlug);
export const PS_STORE_CHECKED_AT = [...STORE.values()].map((r) => r.priceCheckedAt ?? r.checkedAt).sort().at(-1) ?? "";
export const SONY_STORE_CHECKED_AT = (sonyRaw as unknown as SonyDisc[]).map((d) => d.checkedAt).sort().at(-1) ?? "";

export function psPrice(slug: string): PsPrice | null {
  const r = STORE.get(slug);
  if (!r) return null;
  const first = r.editions[0];
  const main = r.status === "ok" && first?.price ? first : null;
  return {
    main,
    others: main ? r.editions.slice(1).filter((e) => e.price) : [],
    psPlus: main?.psPlus ?? [],
    status: r.status,
    note: r.note,
    priceDate: r.priceCheckedAt ?? r.checkedAt,
    conceptId: r.conceptId,
    addons: (r.addons ?? []).map((a) => ({ ...a, cover: parseImage(a.image), url: `https://store.playstation.com/th-th/product/${a.productId}` })),
    onlinePsPlusRequired: r.onlinePsPlusRequired === true,
    storeUrl: r.conceptId ? `https://store.playstation.com/th-th/concept/${r.conceptId}` : null,
  };
}
export function sonyDisc(slug: string): SonyDisc | null {
  return DISCS.find((d) => d.matchedSlug === slug) ?? null;
}
export const hasPsPrice = (slug: string) => psPrice(slug)?.main != null;
export const PS5_LIST_URL = "https://www.playstation.com/th-th/ps5/games/";

export type ThaiFilter = "all" | "any" | "text" | "voice";
export type Ps5Sort = "latest" | "az" | "price";

export function parseThai(v: string | null): ThaiFilter {
  return v === "any" || v === "text" || v === "voice" ? v : "all";
}
export function parsePs5Sort(v: string | null): Ps5Sort {
  return v === "az" ? "az" : v === "price" ? "price" : "latest";
}

export type ThaiBadgeKey = "text" | "voice" | "version" | "none" | "unknown";
export type ThaiBadge = { key: ThaiBadgeKey; tone: "ok" | "none" | "unknown" };

/** Thai-language badges for a card, following the rules in the PS5 spec (issue #20). The label comes from the dictionary (ps5.badges[key]). */
export function thaiBadges(g: Ps5Game): ThaiBadge[] {
  const out: ThaiBadge[] = [];
  if (g.thai.text === true) out.push({ key: "text", tone: "ok" });
  if (g.thai.voice === true) out.push({ key: "voice", tone: "ok" });
  if (out.length) return out;
  if (g.thaiVersion) return [{ key: "version", tone: "ok" }];
  if (g.thai.text === false) return [{ key: "none", tone: "none" }];
  return [{ key: "unknown", tone: "unknown" }];
}

export function platformLabel(g: Ps5Game): string {
  return g.platforms.includes("PS4") ? "PS4 + PS5" : "PS5";
}

export type Ps5Options = { sale?: boolean; psplus?: boolean };

/** Sort key for "cheapest first": free = 0, then THB ascending, no price = last. */
function priceKey(slug: string): number {
  const p = psPrice(slug)?.main?.price;
  return !p ? Infinity : p.kind === "free" ? 0 : p.amount;
}
export function isOnSale(slug: string): boolean {
  const p = psPrice(slug)?.main?.price;
  return p?.kind === "paid" && p.regular != null && p.regular > p.amount;
}

export function filterPs5(games: Ps5Game[], q: string, thai: ThaiFilter, sort: Ps5Sort, opts: Ps5Options = {}): Ps5Game[] {
  const needle = normalize(q);
  const out = games.filter((g) => {
    if (opts.sale && !isOnSale(g.slug)) return false;
    if (opts.psplus && !(psPrice(g.slug)?.psPlus.length)) return false;
    if (thai === "any" && !(g.thai.text === true || g.thaiVersion)) return false;
    if (thai === "text" && g.thai.text !== true) return false;
    if (thai === "voice" && g.thai.voice !== true) return false;
    return !needle || normalize(g.title).includes(needle) || normalize(g.productName).includes(needle);
  });
  return out.sort((a, b) =>
    sort === "az"
      ? a.title.localeCompare(b.title, "th", { sensitivity: "base" })
      : sort === "price"
        ? (priceKey(a.slug) === priceKey(b.slug) ? 0 : priceKey(a.slug) < priceKey(b.slug) ? -1 : 1) || a.title.localeCompare(b.title, "th")
        : b.releaseDate.localeCompare(a.releaseDate) || a.title.localeCompare(b.title, "th"),
  );
}
