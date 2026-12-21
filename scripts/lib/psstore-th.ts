// Shared PlayStation Store Thailand helpers (import-psstore-th, snapshot-psstore-prices).
// The store page /en-th/concept/<id> loads its data from a GraphQL call; we read that JSON instead of scraping text.
// THB only, never converted, never guessed.
import type { Page, Response } from "@playwright/test";
import { sleep } from "./eshop-th.ts";
import { makeImage, type GameImage } from "./image-hosts.ts";
import { buildMedia, mediaImage, mediaVideo, type GameMedia } from "./media.ts";

export type Price =
  | { kind: "free" }
  | { kind: "paid"; amount: number; regular: number | null; discountPercent: number | null; saleEndsAt: string | null };
export type Edition = { name: string; productId: string; platforms: string[]; price: Price | null; psPlus: string[]; image?: GameImage | null };
export type Status = "ok" | "not-found" | "ambiguous" | "no-price" | "not-thb";

// GraphQL shapes (only the fields we read).
export type Param = { name: string; value: string };
export type Cta = {
  type: string;
  action?: { param?: Param[] };
  price?: {
    applicability?: string;
    basePriceValue?: number;
    discountedValue?: number;
    currencyCode?: string;
    isFree?: boolean;
    isTiedToSubscription?: boolean;
    isExclusive?: boolean | null;
    displayUpsellText?: string | null;
    serviceBranding?: string[] | null;
    endTime?: string | number | null;
  } | null;
};
export type GqlProduct = {
  id: string;
  name?: string;
  invariantName?: string;
  platforms?: string[];
  edition?: { name?: string; type?: string } | null;
  webctas?: Cta[] | null;
  media?: GqlMedia[] | null;
};

export type GqlMedia = { role?: string; type?: string; url?: string };

export const STORE = "https://store.playstation.com/en-th";
const GAME_DELAY_MS = 1600; // >= 1.5 s between any two requests
const PS_PLUS_TIERS: { [tier: string]: string } = { "1": "Essential", "2": "Extra", "3": "Premium" };

let lastRequest = 0;
export async function throttle() {
  const wait = lastRequest + GAME_DELAY_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequest = Date.now();
}



/**
 * Concept-level media from the server-rendered concept page. The `conceptRetrieveForCtasWithPrice` fallback has no
 * `media`; the page itself embeds an Apollo cache (`__NEXT_DATA__` -> pageProps.batarangs[...].text, an HTML snippet with
 * a `<script type="application/json">`) where `Concept:<id>.media` lists the store's own images/videos. Returns null if absent.
 */
export function conceptMediaFromNextData(nextData: string, conceptId: string): GqlMedia[] | null {
  let batarangs: { [name: string]: { text?: string } | undefined };
  try {
    batarangs = (JSON.parse(nextData) as { props?: { pageProps?: { batarangs?: typeof batarangs } } }).props?.pageProps?.batarangs ?? {};
  } catch {
    return null;
  }
  for (const name of ["media-carousel", "background-image"]) {
    const m = batarangs[name]?.text?.match(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) continue;
    try {
      const cache = (JSON.parse(m[1]) as { cache?: { [k: string]: { media?: GqlMedia[] | null } | undefined } }).cache;
      const media = cache?.[`Concept:${conceptId}`]?.media;
      if (media?.some((x) => x.url)) return media;
    } catch {
      /* try the next batarang */
    }
  }
  return null;
}

/**
 * Opens the concept page and returns the products of the GraphQL calls the page makes itself.
 * `conceptRetrieveForUpsellWithCtas` lists every edition (with platforms). It is not sent for every game, so when
 * it does not arrive we fall back to `conceptRetrieveForCtasWithPrice` (products or defaultProduct) and read the
 * platform from the product id (`-PPSA` = PS5, `-CUSA` = PS4, Sony's own naming).
 */
export async function fetchProducts(page: Page, conceptId: string): Promise<GqlProduct[] | null> {
  type Concept = { products?: GqlProduct[] | null; defaultProduct?: GqlProduct | null } | null;
  const got: { [op: string]: Concept } = {};
  const onResponse = async (r: Response) => {
    const op = r.url().match(/operationName=(conceptRetrieveForUpsellWithCtas|conceptRetrieveForCtasWithPrice)\b/)?.[1];
    if (!op) return;
    try {
      got[op] = ((await r.json()) as { data?: { conceptRetrieve?: Concept } }).data?.conceptRetrieve ?? null;
    } catch {
      /* ignore bodies that are not JSON */
    }
  };
  page.on("response", onResponse);
  try {
    await throttle();
    await page.goto(`${STORE}/concept/${conceptId}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    const t0 = Date.now();
    let fallbackSince: number | null = null;
    while (Date.now() - t0 < 30_000) {
      if (got.conceptRetrieveForUpsellWithCtas?.products?.length) return got.conceptRetrieveForUpsellWithCtas.products;
      if ("conceptRetrieveForCtasWithPrice" in got) fallbackSince ??= Date.now();
      if (fallbackSince !== null && Date.now() - fallbackSince > 10_000) break; // the upsell call is not coming
      await page.waitForTimeout(250);
    }
  } finally {
    page.off("response", onResponse);
  }
  const c = got.conceptRetrieveForCtasWithPrice;
  const list = c?.products?.some((p) => p.webctas?.length) ? c.products! : c?.defaultProduct ? [c.defaultProduct] : [];
  if (list.length === 0) return null;
  // The fallback call carries no media: use the concept's own media from the page (official store images, same host allowlist).
  const conceptMedia = list.some((p) => !p.media?.length)
    ? conceptMediaFromNextData(await page.evaluate(() => document.getElementById("__NEXT_DATA__")?.textContent ?? "").catch(() => ""), conceptId)
    : null;
  return list.map((p) => ({
    ...p,
    media: p.media?.length ? p.media : conceptMedia,
    platforms: p.platforms ?? (/-PPSA\d/.test(p.id) ? ["PS5"] : /-CUSA\d/.test(p.id) ? ["PS4"] : []),
  }));
}

// ---- Product pages (add-ons) ----
// A product page /en-th/product/<id> is server-rendered: `__NEXT_DATA__` -> pageProps.batarangs[<block>].text is an HTML snippet
// with a `<script type="application/json">` holding an Apollo cache (`Product:<id>`, `GameCTA:<id>` ...). Every block carries a
// different slice of the same cache, so we merge them and follow the `__ref` links.
type Cache = { [key: string]: Record<string, unknown> | undefined };

export function nextDataCache(nextData: string): Cache {
  let batarangs: { [name: string]: { text?: string } | undefined };
  try {
    batarangs = (JSON.parse(nextData) as { props?: { pageProps?: { batarangs?: typeof batarangs } } }).props?.pageProps?.batarangs ?? {};
  } catch {
    return {};
  }
  const merged: Cache = {};
  for (const b of Object.values(batarangs)) {
    for (const m of (b?.text ?? "").matchAll(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)) {
      try {
        const cache = (JSON.parse(m[1]) as { cache?: Cache }).cache ?? {};
        for (const [k, v] of Object.entries(cache)) merged[k] = { ...merged[k], ...v };
      } catch {
        /* not an Apollo cache */
      }
    }
  }
  return merged;
}

/** The product (name, platforms, price CTAs, media) of a product page, in the same shape as the concept API gives. Null if the page lacks it. */
export function productFromNextData(nextData: string, productId: string): GqlProduct | null {
  const cache = nextDataCache(nextData);
  const p = cache[`Product:${productId}`];
  if (!p) return null;
  const ctas: Cta[] = [];
  // Blocks repeat `webctas` either as `__ref` links or as partial inline objects, so we take the full `GameCTA:` entries of this product's SKUs.
  for (const [k, c] of Object.entries(cache)) {
    if (c && k.startsWith("GameCTA:") && k.includes(`:${productId}-`)) ctas.push({ type: String(c.type ?? ""), action: c.action as Cta["action"], price: (c.price as Cta["price"]) ?? null });
  }
  const platforms = (p.platforms as string[] | undefined) ?? (/-PPSA\d/.test(productId) ? ["PS5"] : /-CUSA\d/.test(productId) ? ["PS4"] : []);
  const name = (p.invariantName ?? p.name) as string | undefined;
  if (!name || ctas.length === 0) return null;
  return {
    id: productId,
    name: p.name as string | undefined,
    invariantName: p.invariantName as string | undefined,
    platforms,
    edition: (p.edition as GqlProduct["edition"]) ?? null,
    webctas: ctas,
    media: (p.media as GqlMedia[] | undefined) ?? null,
  };
}

/** Opens a product page and returns its parsed product (null if the store has no such page / no price block). */
export async function fetchProductPage(page: Page, productId: string): Promise<GqlProduct | null> {
  await throttle();
  await page.goto(`${STORE}/product/${productId}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  const nd = await page.evaluate(() => document.getElementById("__NEXT_DATA__")?.textContent ?? "").catch(() => "");
  return productFromNextData(nd, productId);
}

/** One add-on edition (name, platforms, THB price, cover) from a product page. Price rules are the same as for editions. */
export function addonFromProduct(p: GqlProduct): Edition {
  const [e] = toEditions([p]).editions;
  return { ...e, image: coverOf(p) };
}

const PS_PLUS_ONLINE = /PlayStation\s*(?:®|&reg;|&#174;)?\s*Plus required for online (?:multiplayer|play)/i;

/**
 * True only when the store's own text for one of these products says PS Plus is required for online play
 * (the product's LEGAL description). Null = the page says nothing about it – never guessed.
 */
export function onlinePsPlusFromNextData(nextData: string, productIds: string[]): true | null {
  const cache = nextDataCache(nextData);
  for (const id of productIds) {
    const descs = (cache[`Product:${id}`]?.descriptions as { value?: string }[] | undefined) ?? [];
    if (descs.some((d) => d.value && PS_PLUS_ONLINE.test(d.value))) return true;
  }
  return null;
}

export function toIso(t: string | number | null | undefined): string | null {
  if (t === null || t === undefined || t === "") return null;
  const d = new Date(/^\d+$/.test(String(t)) ? Number(t) : String(t));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * A CTA that is not a real purchase for everybody: game trials / demos (they show "Free" but are not the game),
 * subscription upsells (PS Plus, EA Play: "Included", member discounts) and anything labelled Trial/Demo.
 */
export function isNonPurchaseCta(c: Cta): boolean {
  const p = c.price;
  if (/TRIAL|DEMO|UPSELL|SUBSCRIPTION/.test(c.type)) return true;
  if (!p) return true;
  if (p.applicability === "UPSELL" || p.isTiedToSubscription || p.isExclusive) return true;
  if (p.serviceBranding?.some((b) => b !== "NONE")) return true;
  if (p.displayUpsellText && /trial|demo/i.test(p.displayUpsellText)) return true;
  return false;
}

/** Outright price for everybody (not a trial/demo, not "included with PS Plus"). Null = the store shows none. */
export function outrightPrice(ctas: Cta[]): { price: Price | null; currency: string | null } {
  for (const c of ctas) {
    const p = c.price;
    if (!p || isNonPurchaseCta(c)) continue;
    if (p.currencyCode && p.currencyCode !== "THB") return { price: null, currency: p.currencyCode };
    if (p.isFree) return { price: { kind: "free" }, currency: "THB" };
    if (typeof p.basePriceValue !== "number" || typeof p.discountedValue !== "number") continue;
    const base = p.basePriceValue / 100; // the API gives satang: 229000 = THB 2,290.00
    const now = p.discountedValue / 100;
    const onSale = now < base;
    return {
      price: {
        kind: "paid",
        amount: now,
        regular: onSale ? base : null,
        discountPercent: onSale ? Math.round((1 - now / base) * 100) : null,
        saleEndsAt: onSale ? toIso(p.endTime) : null,
      },
      currency: "THB",
    };
  }
  return { price: null, currency: null };
}

/** PS Plus tiers the store page says include this edition ("Extra" etc.). */
export function psPlusTiers(ctas: Cta[]): string[] {
  const out = new Set<string>();
  for (const c of ctas) {
    if (!c.type.startsWith("UPSELL_PS_PLUS") || /TRIAL/.test(c.type)) continue; // a 1.5 h trial is not "included"
    const tier = c.action?.param?.find((p) => p.name === "tierNumber")?.value;
    out.add(tier && PS_PLUS_TIERS[tier] ? PS_PLUS_TIERS[tier] : "PS Plus");
  }
  return [...out];
}

export function toEditions(products: GqlProduct[]): { editions: Edition[]; foreignCurrency: string | null } {
  let foreignCurrency: string | null = null;
  const all = products.map((p) => {
    const ctas = p.webctas ?? [];
    const { price, currency } = outrightPrice(ctas);
    if (currency && currency !== "THB") foreignCurrency = currency;
    const e: Edition = {
      name: p.edition?.name || p.invariantName || p.name || p.id,
      productId: p.id,
      platforms: p.platforms ?? [],
      price,
      psPlus: psPlusTiers(ctas),
    };
    const demo = ctas.some((c) => /DEMO/.test(c.type)) && !ctas.some((c) => /CART|PREORDER|PRE_ORDER/.test(c.type));
    return { e, standard: p.edition?.type === "STANDARD", demo };
  });
  const rank = (x: { e: Edition; standard: boolean; demo: boolean }) =>
    x.demo ? 3 : x.e.platforms.includes("PS5") ? (x.standard ? 0 : 1) : 2;
  // Array.sort is stable: inside a group the store's own order stays.
  all.sort((a, b) => rank(a) - rank(b));
  return { editions: all.map((x) => x.e), foreignCurrency };
}

// Cover preference: portrait banner, then the square game-hub cover, then the edition key art, then MASTER (the store's own
// main image). LOGO / SCREENSHOT / banners are never used. The API gives no sizes, so width/height stay null.
const COVER_ROLES = ["PORTRAIT_BANNER", "GAMEHUB_COVER_ART", "EDITION_KEY_ART", "MASTER"];
export function coverOf(product: GqlProduct | undefined): GameImage | null {
  const imgs = (product?.media ?? []).filter((m) => m.type === "IMAGE");
  for (const role of COVER_ROLES) {
    const img = makeImage("psstore", imgs.find((m) => m.role === role)?.url);
    if (img) return img;
  }
  return null;
}

/** Screenshots (role SCREENSHOT) and trailers (type VIDEO, role PREVIEW) of the main edition, falling back to another product with media. */
export function mediaOf(products: GqlProduct[], main: GqlProduct | undefined, checkedAt: string): GameMedia | null {
  for (const p of [main, ...products]) {
    const list = p?.media ?? [];
    const m = buildMedia(
      "psstore",
      checkedAt,
      list.filter((x) => x.type === "VIDEO").map((x) => mediaVideo("psstore", { src: x.url })),
      list.filter((x) => x.type === "IMAGE" && x.role === "SCREENSHOT").map((x) => mediaImage("psstore", x.url)),
    );
    if (m) return m;
  }
  return null;
}
