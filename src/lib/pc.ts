import raw from "@/data/steam-th/pc-games.json";
import { normalize } from "@/lib/games";

export type PcPrice =
  | { free: true }
  | { free: false; currency: string; initial: number; final: number; discountPercent: number };

export type PcGame = {
  slug: string;
  appid: number;
  title: string;
  developers: string[];
  publishers: string[];
  releaseDate: string | null; // YYYY-MM-DD
  releaseDateRaw: string | null;
  thai: { interface: boolean | null; audio: boolean | null };
  languagesRaw: string | null;
  price: PcPrice | null;
  reviews: { total: number; positivePct: number; summary: string; source: string } | null;
  lists: { topSellerRankTh: number | null; thaiList: boolean };
  sourceUrl: string;
  checkedAt: string;
};

export const PC_GAMES = raw as unknown as PcGame[];
export const PC_CHECKED_AT = PC_GAMES.map((g) => g.checkedAt).sort().at(-1) ?? "";
export const STEAM_URL = "https://store.steampowered.com/";

export type PcThai = "all" | "interface" | "audio";
export type PcSort = "popular" | "az" | "price";

export function parsePcThai(v: string | null): PcThai {
  return v === "interface" || v === "audio" ? v : "all";
}
export function parsePcSort(v: string | null): PcSort {
  return v === "az" || v === "price" ? v : "popular";
}

export function pcPublisher(g: PcGame): string {
  return g.publishers[0] ?? g.developers[0] ?? "";
}

export function isOnSale(g: PcGame): boolean {
  return g.price?.free === false && g.price.discountPercent > 0;
}

export function pcThaiBadge(g: PcGame): { label: string; ok: boolean } {
  if (g.thai.interface === true) return { label: "ภาษาไทย", ok: true };
  if (g.thai.audio === true) return { label: "เสียงไทย", ok: true };
  return { label: "ไม่มีภาษาไทย", ok: false };
}

const BAHT = new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB", currencyDisplay: "narrowSymbol", minimumFractionDigits: 0, maximumFractionDigits: 2 });
/** ฿1,799 or ฿1,274.25 – decimals only when present. */
export function formatBaht(n: number): string {
  return BAHT.format(n).replace(/\s/g, "");
}

function priceKey(g: PcGame): number {
  if (!g.price) return Number.POSITIVE_INFINITY;
  return g.price.free ? -1 : g.price.final;
}

export function filterPc(games: PcGame[], q: string, thai: PcThai, sale: boolean, sort: PcSort): PcGame[] {
  const needle = normalize(q);
  const out = games.filter((g) => {
    if (thai === "interface" && g.thai.interface !== true) return false;
    if (thai === "audio" && g.thai.audio !== true) return false;
    if (sale && !isOnSale(g)) return false;
    return !needle || normalize(g.title).includes(needle);
  });
  const byName = (a: PcGame, b: PcGame) => a.title.localeCompare(b.title, "th", { sensitivity: "base" });
  return out.sort((a, b) => {
    if (sort === "az") return byName(a, b);
    if (sort === "price") return priceKey(a) - priceKey(b) || byName(a, b);
    const ra = a.lists.topSellerRankTh ?? Number.POSITIVE_INFINITY;
    const rb = b.lists.topSellerRankTh ?? Number.POSITIVE_INFINITY;
    return (ra === rb ? 0 : ra - rb) || byName(a, b);
  });
}
