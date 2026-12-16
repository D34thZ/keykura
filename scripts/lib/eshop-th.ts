// Shared helpers for the Nintendo eShop Thailand scripts (import-eshop-th, import-eshop-th-games, snapshot-eshop-prices).
// Sources (public, no login): title nsuid from card links on nintendo.com/th lineup pages, THB prices from
// https://api.ec.nintendo.com/v1/price?country=TH. Never guess, never convert currencies.
import type { Page } from "@playwright/test";

export type Price =
  | { kind: "free" }
  | {
      kind: "paid";
      amount: number;
      currency: "THB";
      regular: number | null;
      discountPercent: number | null;
      saleEndsAt: string | null;
    };
export type PriceStatus = "ok" | "not-found" | "no-price" | "not-thb";
export type Priced = { price: Price | null; status: PriceStatus; note: string | null };
export type ApiPrice = {
  title_id: number;
  sales_status: string;
  regular_price?: { currency: string; raw_value: string };
  discount_price?: { currency: string; raw_value: string; end_datetime?: string };
};
export type LineupCard = { id: string; title: string };

export const DETAIL = "https://www.nintendo.com/th/games/detail.html?id=";
export const LINEUP_BASE = "https://www.nintendo.com/th/games/switch2/lineup/index.html?category=";
export const PRICE_API = "https://api.ec.nintendo.com/v1/price?country=TH&lang=th&ids=";
export const UA = "Keykura-importer/1.0 (+https://github.com/D34thZ/keykura)";
export const DELAY_MS = 1600; // >= 1.5 s between requests
export const PRICE_BATCH = 50; // the price API takes at most 50 ids

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** YYYY-MM-DD in Thai time. */
export const bangkokDate = (d: Date | string = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));

/** Case/accent/punctuation-insensitive form of a name (keeps every word, so editions stay distinct from base games). */
export function normalizeName(title: string): string {
  return title
    .replace(/[™®©]/g, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9ก-๙]+/g, " ")
    .trim();
}

/** Drops the edition / upgrade-pack wording, then normalises, so two names can be compared. */
export function normalizeTitle(title: string): string {
  return normalizeName(
    title
      .replace(/[™®©]/g, "")
      .replace(/[\s–—-]*nintendo switch\s*2\s*edition.*$/i, "")
      .replace(/[\s–—-]*upgrade\s*pack.*$/i, ""),
  );
}

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return (await res.json()) as T;
}

/** Cards (title nsuid + label) on a lineup page, rendered with Playwright. */
export async function lineupCards(page: Page, category: string): Promise<LineupCard[]> {
  await page.goto(LINEUP_BASE + category, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForSelector("li.software-schedule-card", { timeout: 30_000 });
  let last = -1;
  for (let i = 0; i < 20; i++) {
    const n = await page.locator("li.software-schedule-card").count();
    if (n === last) break;
    last = n;
    await page.waitForTimeout(1000);
  }
  const cards = await page.locator("li.software-schedule-card").evaluateAll((els) =>
    els.map((e) => ({
      href: e.querySelector("a")?.getAttribute("href") ?? "",
      title: (e.querySelector(".software-schedule-card-ttl__label")?.textContent ?? "").replace(/\s+/g, " ").trim(),
    })),
  );
  const out: LineupCard[] = [];
  for (const c of cards) {
    const id = c.href.match(/id=(\d{14})/)?.[1];
    if (id && c.title) out.push({ id, title: c.title });
  }
  return out;
}

/** Groups cards by a normalised key; duplicates of the same id collapse. */
export function groupCards(cards: LineupCard[], normalize: (t: string) => string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const c of cards) {
    const key = normalize(c.title);
    map.set(key, [...new Set([...(map.get(key) ?? []), c.id])]);
  }
  return map;
}

export const SEARCH = "https://search.nintendo.jp/nintendo_soft_th/search.json";
export type CatalogueGame = { nsuid: string; title: string; ssitu: string | null; url: string | null };

/**
 * Switch 2 base games (not DLC / bundle / upgrade pack / physical-card duplicate) whose catalogue title
 * normalises exactly to the given title. Catalogue fields: hard "05_BEE" = Switch 2, sctg "dl_soft" = a game
 * (DLC/bundles are "aoc"/"bundle"), id === nsuid (the "<nsuid>-2" rows are card duplicates).
 */
export async function catalogueGames(title: string): Promise<CatalogueGame[]> {
  const d = await getJson<{ result: { items: { id: string; nsuid: string | null; title: string; hard?: string; sctg?: string | null; sform?: string; ssitu?: string | null; url?: string | null }[] } }>(
    `${SEARCH}?q=${encodeURIComponent(title)}&limit=100`,
  );
  const want = normalizeName(title);
  const out = new Map<string, CatalogueGame>();
  for (const it of d.result.items) {
    if (!it.nsuid || it.id !== it.nsuid || it.hard !== "05_BEE" || it.sctg !== "dl_soft") continue;
    if (/upgrade\s*pack|\bdemo\b|trial|bundle/i.test(it.title) || normalizeName(it.title) !== want) continue;
    out.set(it.nsuid, { nsuid: it.nsuid, title: it.title.trim(), ssitu: it.ssitu ?? null, url: it.url ?? null });
  }
  return [...out.values()];
}

export function toPrice(p: ApiPrice | undefined): Priced & { found: boolean } {
  if (!p || p.sales_status === "not_found") return { found: false, price: null, status: "not-found", note: "ราคา API ไม่พบ id นี้ในไทย" };
  const reg = p.regular_price;
  if (!reg) return { found: true, price: null, status: "no-price", note: `สถานะ ${p.sales_status} ไม่มีราคา` };
  const disc = p.discount_price;
  if (reg.currency !== "THB" || (disc && disc.currency !== "THB")) {
    return { found: true, price: null, status: "not-thb", note: `สกุลเงิน ${reg.currency}` };
  }
  const regular = Number(reg.raw_value);
  const current = disc ? Number(disc.raw_value) : regular;
  if (!Number.isFinite(regular) || !Number.isFinite(current)) {
    return { found: true, price: null, status: "no-price", note: "ค่าราคาอ่านไม่ได้" };
  }
  if (current === 0 && !disc) return { found: true, price: { kind: "free" }, status: "ok", note: null };
  const isSale = !!disc && current < regular;
  return {
    found: true,
    status: "ok",
    note: null,
    price: {
      kind: "paid",
      amount: current,
      currency: "THB",
      regular: isSale ? regular : null,
      discountPercent: isSale ? Math.round(((regular - current) / regular) * 100) : null,
      saleEndsAt: isSale ? (disc?.end_datetime ?? null) : null,
    },
  };
}

/**
 * Price API lookups, <= 50 ids per request, >= 1.5 s apart.
 * tolerant=false: any failed batch throws. tolerant=true: failed batches are logged and listed in `failed`.
 */
export async function fetchPrices(ids: string[], tolerant = false): Promise<{ prices: Map<string, ApiPrice>; failed: Set<string> }> {
  const prices = new Map<string, ApiPrice>();
  const failed = new Set<string>();
  const uniq = [...new Set(ids)];
  for (let i = 0; i < uniq.length; i += PRICE_BATCH) {
    const batch = uniq.slice(i, i + PRICE_BATCH);
    if (i > 0) await sleep(DELAY_MS);
    try {
      const d = await getJson<{ prices: ApiPrice[] }>(PRICE_API + batch.join(","));
      for (const p of d.prices) prices.set(String(p.title_id), p);
    } catch (err) {
      if (!tolerant) throw err;
      console.warn(`price batch ${i / PRICE_BATCH + 1} failed (${(err as Error).message})`);
      for (const id of batch) failed.add(id);
    }
  }
  return { prices, failed };
}
