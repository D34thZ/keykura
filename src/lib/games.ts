import raw from "@/data/nintendo-th/switch2-games.json";
import eshopRaw from "@/data/eshop-th/games.json";
import type { ThPrice } from "@/lib/editions";
export { formatBaht } from "./money";
import { normalize } from "./normalize";
import { parseImage, type GameImage } from "./cover";

export type Game = {
  slug: string;
  title: string;
  publisher: string;
  releaseDateTh: string; // YYYY-MM-DD
  bundle?: boolean;
  formats: string[];
  sourceUrl: string;
  checkedAt: string;
  /** Cover from the Nintendo lineup card (hotlinked, allowlisted); null = none. */
  image: GameImage | null;
  /** Thai Nintendo eShop price (THB, download version). null = not confirmed. */
  thPrice: ThPrice | null;
  /** eShop salesStatus: "onsale" | "pre_order" | "sales_termination" | "not_found" | null */
  thSalesStatus: string | null;
  thStatus: "ok" | "not-found";
  thNsuid: string | null;
  thSourceUrl: string | null; // price API
  thPageUrl: string | null; // Nintendo TH game page
  /** YYYY-MM-DD the price was last fetched (priceCheckedAt ?? checkedAt). */
  thPriceDate: string | null;
};

export type FormatFilter = "all" | "cartridge" | "digital";
export type SortKey = "latest" | "title" | "price";

type EshopRecord = {
  slug: string;
  nsuid: string | null;
  price: (ThPrice & { currency?: string }) | null;
  salesStatus: string | null;
  status: string;
  sourceUrl: string | null;
  pageUrl: string | null;
  checkedAt: string;
  priceCheckedAt?: string;
};
const eshop = new Map((eshopRaw as unknown as EshopRecord[]).map((r) => [r.slug, r]));

/** Only THB prices from the eShop price API are kept; anything else is "not confirmed". */
function thFields(r: EshopRecord | undefined): Pick<Game, "thPrice" | "thSalesStatus" | "thStatus" | "thNsuid" | "thSourceUrl" | "thPageUrl" | "thPriceDate"> {
  const p = r?.price;
  const ok = !!r && !!p && r.status === "ok" && (p.kind === "free" || (p.kind === "paid" && (p.currency ?? "THB") === "THB"));
  if (!r || !ok || !p) {
    return { thPrice: null, thSalesStatus: r?.salesStatus ?? null, thStatus: "not-found", thNsuid: r?.nsuid ?? null, thSourceUrl: null, thPageUrl: r?.pageUrl ?? null, thPriceDate: null };
  }
  const thPrice: ThPrice =
    p.kind === "free"
      ? { kind: "free" }
      : { kind: "paid", amount: p.amount, regular: p.regular ?? null, discountPercent: p.discountPercent ?? null, saleEndsAt: p.saleEndsAt ?? null };
  return {
    thPrice,
    thSalesStatus: r.salesStatus ?? null,
    thStatus: "ok",
    thNsuid: r.nsuid,
    thSourceUrl: r.sourceUrl,
    thPageUrl: r.pageUrl,
    thPriceDate: (r.priceCheckedAt ?? r.checkedAt).slice(0, 10),
  };
}

export const GAMES: Game[] = (raw as unknown as (Omit<Game, keyof ReturnType<typeof thFields> | "image"> & { image?: unknown })[]).map((g) => ({
  ...g,
  image: parseImage(g.image),
  ...thFields(eshop.get(g.slug)),
}));

/** Discounted right now (paid price with a discount percentage). */
export function isOnSale(g: Game): boolean {
  return g.thPrice?.kind === "paid" && (g.thPrice.discountPercent ?? 0) > 0;
}

/** free first (-1), then cheapest to most expensive, unconfirmed last. */
function priceKey(g: Game): number {
  if (!g.thPrice) return Number.POSITIVE_INFINITY;
  return g.thPrice.kind === "free" ? -1 : g.thPrice.amount;
}

const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** "2025-06-26" -> "26 มิ.ย. 2025" (no Date object, so no timezone surprises) */
export function formatThaiDate(iso: string): string {
  // Steam data stores full timestamps ("2026-12-15T13:48:54.039Z"); only the date part is shown
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return "ยังไม่ยืนยัน";
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export { normalize };

export function parseFormat(v: string | null): FormatFilter {
  return v === "cartridge" || v === "digital" ? v : "all";
}
export function parseSort(v: string | null): SortKey {
  return v === "title" || v === "price" ? v : "latest";
}

export function hasCartridge(g: Game) {
  return g.formats.includes("cartridge");
}

export function filterGames(games: Game[], q: string, format: FormatFilter, sort: SortKey, sale = false): Game[] {
  const needle = normalize(q);
  const out = games.filter((g) => {
    if (format === "cartridge" && !hasCartridge(g)) return false;
    if (format === "digital" && hasCartridge(g)) return false;
    if (sale && !isOnSale(g)) return false;
    return !needle || normalize(g.title).includes(needle);
  });
  const byName = (a: Game, b: Game) => a.title.localeCompare(b.title, "en", { sensitivity: "base" });
  return out.sort((a, b) =>
    sort === "title"
      ? byName(a, b)
      : sort === "price"
        ? priceKey(a) - priceKey(b) || byName(a, b)
        : b.releaseDateTh.localeCompare(a.releaseDateTh) || a.title.localeCompare(b.title, "en"),
  );
}
