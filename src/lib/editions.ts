import editionsRaw from "@/data/nintendo-th/switch2-editions.json";
import pricesRaw from "@/data/upgrade-prices.json";
import { normalize } from "@/lib/games";

export type Upgrade = { kind: "free" } | { kind: "paid"; amount: number; currency: "USD" };
export type PriceRecord = {
  editionSlug: string;
  upgrade: Upgrade;
  freeWith?: string;
  sourceTitle: string;
  sourceUrl: string;
  checkedAt: string;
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
  price: PriceRecord | null; // null = not confirmed
};
export type PriceFilter = "all" | "free" | "paid" | "box";

export const PRICE_SOURCE_URL = "https://nintendoeverything.com/list-of-all-prices-for-nintendo-switch-2-upgrade-packs/";

export function cleanTitle(t: string): string {
  return t
    .replace(/[™®]/g, "")
    .replace(/\s*[–—:-]?\s*Nintendo Switch 2 Edition\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

const prices = new Map((pricesRaw as PriceRecord[]).map((p) => [p.editionSlug, p]));

export const EDITIONS: Edition[] = (editionsRaw as { slug: string; title: string; publisher: string; releaseDateTh: string; bundle?: boolean; formats: string[]; sourceUrl: string; checkedAt: string }[])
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
    price: prices.get(e.slug) ?? null,
  }))
  .sort((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base" }));

export function parsePrice(v: string | null): PriceFilter {
  return v === "free" || v === "paid" || v === "box" ? v : "all";
}

export function hasBox(e: Edition) {
  return e.formats.includes("cartridge");
}

export function formatUsd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

export function filterEditions(list: Edition[], q: string, price: PriceFilter): Edition[] {
  const needle = normalize(q);
  return list.filter((e) => {
    if (price === "free" && e.price?.upgrade.kind !== "free") return false;
    if (price === "paid" && e.price?.upgrade.kind !== "paid") return false;
    if (price === "box" && !hasBox(e)) return false;
    return !needle || normalize(e.title).includes(needle);
  });
}
