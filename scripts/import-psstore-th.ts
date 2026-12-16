// THB prices of PS5 games from the PlayStation Store Thailand (digital editions only).
// Run: npm run import:psstore-th [-- --limit N] [-- --only slug,slug]   (needs `npx playwright install chromium` once)
//
// How a game is matched (never guessed):
//   1. The game page on playstation.com/th-th/games/<slug>/ (sourceUrl in ps5-games.json) embeds its own store
//      `conceptId`. Exactly one distinct id -> matched ("page-conceptId"). More than one -> "ambiguous".
//   2. No id on the page -> the store search; accepted only if exactly ONE concept's name equals the game title
//      after normalising ("store-search"). Zero -> "not-found", several -> "ambiguous".
// Prices: the store page /en-th/concept/<id> loads its data from a GraphQL call (operation
// `conceptRetrieveForUpsellWithCtas`); we read that JSON instead of scraping text. THB only, no conversion.
// Output: src/data/psstore-th/games.json. With --limit/--only the result is merged into the existing file.
import { chromium, type Page, type Response } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bangkokDate, normalizeName, sleep, UA } from "./lib/eshop-th.ts";

type Price =
  | { kind: "free" }
  | { kind: "paid"; amount: number; regular: number | null; discountPercent: number | null; saleEndsAt: string | null };
type Edition = { name: string; productId: string; platforms: string[]; price: Price | null; psPlus: string[] };
type Status = "ok" | "not-found" | "ambiguous" | "no-price" | "not-thb";
type GameRecord = {
  slug: string;
  conceptId: string | null;
  editions: Edition[];
  status: Status;
  note: string | null;
  sourceUrl: string;
  checkedAt: string;
  idMethod?: string; // kept out of the file; used for the console report
};
type Game = { slug: string; title: string; sourceUrl: string };

// GraphQL shapes (only the fields we read).
type Param = { name: string; value: string };
type Cta = {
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
type GqlProduct = {
  id: string;
  name?: string;
  invariantName?: string;
  platforms?: string[];
  edition?: { name?: string; type?: string } | null;
  webctas?: Cta[] | null;
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const GAMES_FILE = join(ROOT, "src", "data", "playstation-th", "ps5-games.json");
const OUT_FILE = join(ROOT, "src", "data", "psstore-th", "games.json");
const STORE = "https://store.playstation.com/en-th";
const GAME_DELAY_MS = 1600; // >= 1.5 s between any two requests
const PS_PLUS_TIERS: { [tier: string]: string } = { "1": "Essential", "2": "Extra", "3": "Premium" };

let lastRequest = 0;
async function throttle() {
  const wait = lastRequest + GAME_DELAY_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequest = Date.now();
}

/** Distinct concept ids and product ids that a playstation.com game page embeds. */
async function idsFromGamePage(url: string): Promise<{ concepts: string[]; products: string[] }> {
  await throttle();
  const res = await fetch(url, { headers: { "user-agent": UA, "accept-language": "th-TH,th;q=0.9" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const html = await res.text();
  const concepts = new Set([...html.matchAll(/conceptId(?:&quot;|&#34;|")\s*:\s*(?:&quot;|&#34;|")(\d+)/g)].map((m) => m[1]));
  const products = new Set([...html.matchAll(/store\.playstation\.com\/[a-z]{2}-[a-z]{2}\/product\/([A-Z0-9_-]+)/g)].map((m) => m[1]));
  return { concepts: [...concepts], products: [...products] };
}

/** Store search: concept ids whose name equals the title exactly (after normalising). */
async function searchConcepts(page: Page, title: string): Promise<string[]> {
  await throttle();
  await page.goto(`${STORE}/search/${encodeURIComponent(title)}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForSelector('a[href*="/concept/"]', { state: "attached", timeout: 15_000 }).catch(() => {});
  const cards = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLAnchorElement>('a[href*="/concept/"]')].map((a) => ({
      href: a.getAttribute("href") ?? "",
      text: (a.querySelector('[data-qa$="#product-name"]')?.textContent ?? a.textContent ?? "").replace(/\s+/g, " ").trim(),
    })),
  );
  const want = normalizeName(title);
  const ids = new Set<string>();
  for (const c of cards) {
    const id = c.href.match(/\/concept\/(\d+)/)?.[1];
    if (id && normalizeName(c.text) === want) ids.add(id);
  }
  return [...ids];
}

/**
 * Opens the concept page and returns the products of the GraphQL calls the page makes itself.
 * `conceptRetrieveForUpsellWithCtas` lists every edition (with platforms). It is not sent for every game, so when
 * it does not arrive we fall back to `conceptRetrieveForCtasWithPrice` (products or defaultProduct) and read the
 * platform from the product id (`-PPSA` = PS5, `-CUSA` = PS4, Sony's own naming).
 */
async function fetchProducts(page: Page, conceptId: string): Promise<GqlProduct[] | null> {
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
  return list.map((p) => ({
    ...p,
    platforms: p.platforms ?? (/-PPSA\d/.test(p.id) ? ["PS5"] : /-CUSA\d/.test(p.id) ? ["PS4"] : []),
  }));
}

function toIso(t: string | number | null | undefined): string | null {
  if (t === null || t === undefined || t === "") return null;
  const d = new Date(/^\d+$/.test(String(t)) ? Number(t) : String(t));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * A CTA that is not a real purchase for everybody: game trials / demos (they show "Free" but are not the game),
 * subscription upsells (PS Plus, EA Play: "Included", member discounts) and anything labelled Trial/Demo.
 */
function isNonPurchaseCta(c: Cta): boolean {
  const p = c.price;
  if (/TRIAL|DEMO|UPSELL|SUBSCRIPTION/.test(c.type)) return true;
  if (!p) return true;
  if (p.applicability === "UPSELL" || p.isTiedToSubscription || p.isExclusive) return true;
  if (p.serviceBranding?.some((b) => b !== "NONE")) return true;
  if (p.displayUpsellText && /trial|demo/i.test(p.displayUpsellText)) return true;
  return false;
}

/** Outright price for everybody (not a trial/demo, not "included with PS Plus"). Null = the store shows none. */
function outrightPrice(ctas: Cta[]): { price: Price | null; currency: string | null } {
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
function psPlusTiers(ctas: Cta[]): string[] {
  const out = new Set<string>();
  for (const c of ctas) {
    if (!c.type.startsWith("UPSELL_PS_PLUS") || /TRIAL/.test(c.type)) continue; // a 1.5 h trial is not "included"
    const tier = c.action?.param?.find((p) => p.name === "tierNumber")?.value;
    out.add(tier && PS_PLUS_TIERS[tier] ? PS_PLUS_TIERS[tier] : "PS Plus");
  }
  return [...out];
}

function toEditions(products: GqlProduct[]): { editions: Edition[]; foreignCurrency: string | null } {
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

async function importGame(page: Page, g: Game, checkedAt: string): Promise<GameRecord> {
  const base = { slug: g.slug, sourceUrl: g.sourceUrl, checkedAt };
  const miss = (status: Status, note: string, conceptId: string | null = null, idMethod?: string): GameRecord => ({
    ...base, conceptId, editions: [], status, note, idMethod,
  });

  // 1) find the concept id
  const { concepts, products } = await idsFromGamePage(g.sourceUrl);
  let conceptId: string | null = null;
  let idMethod = "page-conceptId";
  let preFetched: GqlProduct[] | null = null;
  let pickNote: string | null = null;
  if (concepts.length > 1) {
    // Pick only if exactly one concept contains a PS5 product that the game page itself links to.
    const ps5Links = products.filter((id) => /-PPSA\d/.test(id));
    const hits: { id: string; gql: GqlProduct[] }[] = [];
    if (ps5Links.length) {
      for (const id of concepts) {
        const gql = await fetchProducts(page, id);
        if (gql?.some((p) => ps5Links.includes(p.id) && p.platforms?.includes("PS5"))) hits.push({ id, gql });
      }
    }
    if (hits.length !== 1) return miss("ambiguous", `หน้า Sony มี conceptId หลายตัว: ${concepts.join(", ")}`, null, idMethod);
    conceptId = hits[0].id;
    preFetched = hits[0].gql;
    idMethod = "page-conceptId+product";
    pickNote = `หน้า Sony มี conceptId ${concepts.join(", ")} – เลือก ${conceptId} เพราะเป็น concept เดียวที่มีสินค้า PS5 ตรงกับลิงก์สินค้าในหน้า Sony (${ps5Links.join(", ")})`;
  } else if (concepts.length === 1) conceptId = concepts[0];
  else {
    idMethod = "store-search";
    const found = await searchConcepts(page, g.title);
    if (found.length > 1) return miss("ambiguous", `ค้นในร้านเจอชื่อตรงกันหลาย concept: ${found.join(", ")}`, null, idMethod);
    if (found.length === 0) {
      const hint = products.length ? ` (หน้า Sony มีลิงก์สินค้า ${products[0]} แต่ไม่มี concept)` : "";
      return miss("not-found", `ไม่พบ conceptId ในหน้า Sony และค้นในร้านไม่เจอชื่อที่ตรงเป๊ะ${hint}`, null, idMethod);
    }
    conceptId = found[0];
  }

  // 2) read the editions + prices
  const gql = preFetched ?? (await fetchProducts(page, conceptId));
  if (!gql || gql.length === 0) return miss("not-found", "หน้าร้านไม่มีข้อมูลสินค้าของ concept นี้", conceptId, idMethod);
  const { editions, foreignCurrency } = toEditions(gql);
  const main = editions[0];
  if (!main.platforms.includes("PS5")) return { ...base, conceptId, editions, status: "no-price", note: "ไม่มี edition ที่ลง PS5 ใน concept นี้", idMethod };
  if (!main.price) {
    const status: Status = foreignCurrency ? "not-thb" : "no-price";
    const note = foreignCurrency ? `ราคาไม่ใช่บาท (${foreignCurrency}) จึงไม่เก็บ` : "ร้านไม่แสดงราคาซื้อขาดของ edition หลัก (มีแต่ trial/demo หรือราคาสมาชิก PS Plus – ไม่เดาเป็นราคาปกติ)";
    return { ...base, conceptId, editions, status, note, idMethod };
  }
  const standardPs5 = gql.filter((p) => p.edition?.type === "STANDARD" && p.platforms?.includes("PS5")).length;
  const note = [pickNote, standardPs5 > 1 ? `มี Standard ที่ลง PS5 ${standardPs5} รายการ – ใช้ตัวแรกตามลำดับของร้านเป็นราคาหลัก` : null].filter(Boolean).join(" | ") || null;
  return { ...base, conceptId, editions, status: "ok", note, idMethod };
}

async function main() {
  const arg = (n: string) => {
    const i = process.argv.indexOf(n);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  const limit = arg("--limit") !== undefined ? Number(arg("--limit")) : Infinity;
  if (!(limit > 0)) throw new Error("--limit needs a positive number");
  const only = arg("--only")?.split(",").map((s) => s.trim()).filter(Boolean);
  const partial = only !== undefined || limit !== Infinity;

  let games = JSON.parse(readFileSync(GAMES_FILE, "utf8")) as Game[];
  if (only) {
    const unknown = only.filter((s) => !games.some((g) => g.slug === s));
    if (unknown.length) throw new Error(`unknown slug(s): ${unknown.join(", ")}`);
    games = games.filter((g) => only.includes(g.slug));
  }
  games = games.slice(0, limit);
  const checkedAt = bangkokDate();

  const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  const results: GameRecord[] = [];
  let errors = 0;
  try {
    const ctx = await browser.newContext({ userAgent: UA, locale: "en-TH" });
    const page = await ctx.newPage();
    for (const [i, g] of games.entries()) {
      try {
        results.push(await importGame(page, g, checkedAt));
      } catch (e) {
        errors++;
        console.warn(`error ${g.slug}: ${(e as Error).message} (keeps the old record, if any)`);
      }
      if ((i + 1) % 10 === 0) console.log(`  ${i + 1}/${games.length}`);
    }
  } finally {
    await browser.close();
  }

  // Merge with the old file (kept for games not fetched now), in ps5-games.json order.
  const all = JSON.parse(readFileSync(GAMES_FILE, "utf8")) as Game[];
  const old = new Map<string, GameRecord>();
  if (existsSync(OUT_FILE)) for (const r of JSON.parse(readFileSync(OUT_FILE, "utf8")) as GameRecord[]) old.set(r.slug, r);
  const fresh = new Map(results.map((r) => [r.slug, r]));
  const out = all
    .map((g) => fresh.get(g.slug) ?? old.get(g.slug))
    .filter((r): r is GameRecord => !!r)
    .map((r) => ({ ...r, idMethod: undefined })); // JSON.stringify drops undefined
  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(out, null, 2) + "\n");

  // Report
  console.log("\nslug | conceptId | edition หลัก | ราคา | psPlus | status | วิธีหา id");
  for (const r of results) {
    const m = r.editions[0];
    const p = m?.price;
    const price = !p ? "-" : p.kind === "free" ? "ฟรี" : p.regular ? `${p.amount} (ปกติ ${p.regular}, -${p.discountPercent}%)` : `${p.amount}`;
    console.log([r.slug, r.conceptId ?? "-", m ? `${m.name} [${m.platforms.join("/")}]` : "-", price, m?.psPlus.join(",") || "-", r.status, r.idMethod ?? "-"].join(" | "));
    if (r.note) console.log(`    note: ${r.note}`);
  }
  const by = (s: Status) => results.filter((r) => r.status === s).length;
  const priced = results.filter((r) => r.status === "ok").map((r) => r.editions[0].price);
  console.log(
    `\n${partial ? "partial run (merged into file)" : "full run"}: ${results.length} games, errors: ${errors}\n` +
      `status: ok ${by("ok")}, not-found ${by("not-found")}, ambiguous ${by("ambiguous")}, no-price ${by("no-price")}, not-thb ${by("not-thb")}\n` +
      `free ${priced.filter((p) => p?.kind === "free").length}, paid ${priced.filter((p) => p?.kind === "paid").length}, ` +
      `on sale ${priced.filter((p) => p?.kind === "paid" && p.regular !== null).length}`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
