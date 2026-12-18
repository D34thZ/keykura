import editionsRaw from "@/data/nintendo-th/switch2-editions.json";
import pricesRaw from "@/data/upgrade-prices.json";
import thRaw from "@/data/eshop-th/upgrade-packs.json";
import { normalize } from "@/lib/games";
import { parseImage, type GameImage } from "@/lib/cover";

export type Upgrade = { kind: "free" } | { kind: "paid"; amount: number; currency: "USD" };
export type PriceRecord = {
  editionSlug: string;
  upgrade: Upgrade;
  freeWith?: string;
  sourceTitle: string;
  sourceUrl: string;
  checkedAt: string;
};
/** Thai Nintendo eShop upgrade-pack price (THB). This is the price we show as "the price". */
export type ThPrice =
  | { kind: "free" }
  | { kind: "paid"; amount: number; regular: number | null; discountPercent: number | null; saleEndsAt: string | null };
export type ThStatus = "ok" | "not-found";
type ThRecord = {
  editionSlug: string;
  price: (ThPrice & { currency?: string }) | null;
  upgradeNsuid?: string | null;
  titleNsuid?: string | null;
  /** Price of the Switch 2 Edition game itself (download version). */
  gamePrice?: { price: (ThPrice & { currency?: string }) | null; status?: string } | null;
  status: string;
  sourceUrl: string | null;
  pageUrl: string | null;
  checkedAt: string;
  priceCheckedAt?: string;
};
export type Edition = {
  slug: string;
  title: string; // without "– Nintendo Switch 2 Edition"
  fullTitle: string;
  publisher: string;
  releaseDateTh: string;
  bundle: boolean;
  formats: string[];
  sourceUrl: string;
  checkedAt: string;
  image: GameImage | null; // Nintendo lineup card cover (allowlisted hotlink)
  /** US reference price (Nintendo Everything, USD). Only shown as a small reference on the game page. */
  price: PriceRecord | null;
  /** Thai eShop price; null = not confirmed. */
  thPrice: ThPrice | null;
  thStatus: ThStatus;
  thSourceUrl: string | null; // price API
  thPageUrl: string | null; // Nintendo TH game page
  thCheckedAt: string | null;
  /** Price of the Switch 2 Edition game itself (eShop download version, THB); null = not confirmed. */
  gamePrice: ThPrice | null;
  upgradeNsuid: string | null;
  titleNsuid: string | null;
};
export type PriceFilter = "all" | "free" | "paid" | "box";
export type EditionSort = "title" | "price";

export const PRICE_SOURCE_URL = "https://nintendoeverything.com/list-of-all-prices-for-nintendo-switch-2-upgrade-packs/";
export const ESHOP_TH_URL = "https://www.nintendo.com/th/";

export function cleanTitle(t: string): string {
  return t
    .replace(/[™®]/g, "")
    .replace(/\s*[–—:-]?\s*Nintendo Switch 2 Edition\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function thFields(r: ThRecord | undefined): Pick<Edition, "thPrice" | "thStatus" | "thSourceUrl" | "thPageUrl" | "thCheckedAt"> {
  if (!r || !r.price) {
    return { thPrice: null, thStatus: "not-found", thSourceUrl: null, thPageUrl: r?.pageUrl ?? null, thCheckedAt: r?.checkedAt ?? null };
  }
  const p = r.price;
  const thPrice: ThPrice =
    p.kind === "free"
      ? { kind: "free" }
      : { kind: "paid", amount: p.amount, regular: p.regular ?? null, discountPercent: p.discountPercent ?? null, saleEndsAt: p.saleEndsAt ?? null };
  return { thPrice, thStatus: "ok", thSourceUrl: r.sourceUrl, thPageUrl: r.pageUrl, thCheckedAt: r.checkedAt };
}

function toThb(p: (ThPrice & { currency?: string }) | null | undefined): ThPrice | null {
  if (!p) return null;
  if (p.kind === "free") return { kind: "free" };
  if ((p.currency ?? "THB") !== "THB") return null;
  return { kind: "paid", amount: p.amount, regular: p.regular ?? null, discountPercent: p.discountPercent ?? null, saleEndsAt: p.saleEndsAt ?? null };
}

function gameFields(r: ThRecord | undefined): Pick<Edition, "gamePrice" | "upgradeNsuid" | "titleNsuid"> {
  return {
    gamePrice: r?.gamePrice?.status === "ok" || (r?.gamePrice && r.gamePrice.status === undefined) ? toThb(r.gamePrice.price) : null,
    upgradeNsuid: r?.upgradeNsuid ?? null,
    titleNsuid: r?.titleNsuid ?? null,
  };
}

const thRecords = new Map((thRaw as unknown as ThRecord[]).map((r) => [r.editionSlug, r]));
const prices = new Map((pricesRaw as PriceRecord[]).map((p) => [p.editionSlug, p]));

export const EDITIONS: Edition[] = (editionsRaw as { slug: string; title: string; publisher: string; releaseDateTh: string; bundle?: boolean; formats: string[]; sourceUrl: string; checkedAt: string; image?: unknown }[])
  .map((e) => ({
    slug: e.slug,
    title: cleanTitle(e.title),
    fullTitle: e.title,
    publisher: e.publisher,
    releaseDateTh: e.releaseDateTh,
    bundle: e.bundle === true,
    formats: e.formats,
    sourceUrl: e.sourceUrl,
    checkedAt: e.checkedAt,
    image: parseImage(e.image),
    price: prices.get(e.slug) ?? null,
    ...thFields(thRecords.get(e.slug)),
    ...gameFields(thRecords.get(e.slug)),
  }))
  .sort((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base" }));

/** Latest Thai-price check date across all editions (yyyy-mm-dd). */
export const TH_PRICE_CHECKED_AT: string = EDITIONS.map((e) => e.thCheckedAt ?? "").sort().at(-1) || EDITIONS[0].checkedAt;

export function parsePrice(v: string | null): PriceFilter {
  return v === "free" || v === "paid" || v === "box" ? v : "all";
}

export function parseSort(v: string | null): EditionSort {
  return v === "price" ? "price" : "title";
}

export function hasBox(e: Edition) {
  return e.formats.includes("cartridge");
}

export function formatUsd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

/** free first (-1), then cheapest to most expensive, unconfirmed last. */
function priceKey(e: Edition): number {
  if (!e.thPrice) return Number.POSITIVE_INFINITY;
  return e.thPrice.kind === "free" ? -1 : e.thPrice.amount;
}

export function priceCounts(list: Edition[]) {
  let free = 0, paid = 0, unconfirmed = 0;
  for (const e of list) {
    if (e.thPrice?.kind === "free") free++;
    else if (e.thPrice?.kind === "paid") paid++;
    else unconfirmed++;
  }
  return { free, paid, unconfirmed };
}

/** `box` is its own filter; the old `price=box` URL value still means box-only. */
export function filterEditions(list: Edition[], q: string, price: PriceFilter, sort: EditionSort = "title", box = false): Edition[] {
  const needle = normalize(q);
  const boxOnly = box || price === "box";
  const out = list.filter((e) => {
    if (price === "free" && e.thPrice?.kind !== "free") return false;
    if (price === "paid" && e.thPrice?.kind !== "paid") return false;
    if (boxOnly && !hasBox(e)) return false;
    return !needle || normalize(e.title).includes(needle);
  });
  if (sort === "price") {
    return out
      .map((e, i) => ({ e, i }))
      .sort((a, b) => priceKey(a.e) - priceKey(b.e) || a.i - b.i)
      .map((x) => x.e);
  }
  return out;
}
