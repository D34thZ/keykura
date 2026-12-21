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
import { chromium, type Page } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { GameImage } from "./lib/image-hosts.ts";
import type { GameMedia, MediaFile } from "./lib/media.ts";
import { bangkokDate, normalizeName, UA } from "./lib/eshop-th.ts";
import { addonFromProduct, coverOf, fetchProductPage, fetchProducts, mediaOf, onlinePsPlusFromNextData, STORE, throttle, toEditions, type Edition, type GqlProduct, type Status } from "./lib/psstore-th.ts";

type GameRecord = {
  slug: string;
  conceptId: string | null;
  editions: Edition[];
  addons?: Edition[]; // optional add-on packs from owner-checked product pages (never mixed into `editions`, never the main price)
  onlinePsPlusRequired?: true; // only when the store's own text says so
  status: Status;
  note: string | null;
  image: GameImage | null; // cover of the main edition (image.api.playstation.com only)
  sourceUrl: string;
  checkedAt: string;
  idMethod?: string; // kept out of the file; used for the console report
  media?: GameMedia | null; // goes to media.json, not into this file
};
type Game = { slug: string; title: string; sourceUrl: string };

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const GAMES_FILE = join(ROOT, "src", "data", "playstation-th", "ps5-games.json");
const OUT_FILE = join(ROOT, "src", "data", "psstore-th", "games.json");
const MEDIA_FILE = join(ROOT, "src", "data", "psstore-th", "media.json");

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


// Owner-checked store product links for games whose Sony page is ambiguous (src/data/psstore-th/overrides.json).
// - productIds: PS5 product links that pick between several concepts Sony's page links
// - conceptId: use this concept directly (skips the choice; the store must still return its products, else not-found)
// - addons: optional add-on product ids; read from the store's product page, kept in `addons`
type Override = { productIds?: string[]; conceptId?: string; addons?: string[]; verifiedBy: string };
const OVERRIDES_FILE = join(ROOT, "src", "data", "psstore-th", "overrides.json");
const overrides: { [slug: string]: Override } = existsSync(OVERRIDES_FILE) ? JSON.parse(readFileSync(OVERRIDES_FILE, "utf8")) : {};

/** Concept ids that the store's own product page links to (owner-given product link, used when Sony's game page does not lead to it). */
async function conceptsOfProductPage(page: Page, productId: string): Promise<string[]> {
  await throttle();
  await page.goto(`${STORE}/product/${productId}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(3_000);
  const html = await page.content();
  return [...new Set([...html.matchAll(/\/concept\/(\d+)/g), ...html.matchAll(/"conceptId"\s*:\s*"?(\d+)/g)].map((m) => m[1]))];
}

async function importMain(page: Page, g: Game, checkedAt: string): Promise<GameRecord> {
  const base = { slug: g.slug, sourceUrl: g.sourceUrl, checkedAt };
  const miss = (status: Status, note: string, conceptId: string | null = null, idMethod?: string): GameRecord => ({
    ...base, conceptId, editions: [], status, note, image: null, idMethod,
  });

  // 1) find the concept id
  const ov0 = overrides[g.slug];
  const { concepts, products } = ov0?.conceptId ? { concepts: [] as string[], products: [] as string[] } : await idsFromGamePage(g.sourceUrl);
  let conceptId: string | null = null;
  let idMethod = "page-conceptId";
  let preFetched: GqlProduct[] | null = null;
  let pickNote: string | null = null;
  if (ov0?.conceptId) {
    conceptId = ov0.conceptId;
    idMethod = "owner-concept";
    pickNote = `ใช้ concept ${conceptId} ที่บอสตรวจให้ (${ov0.verifiedBy})`;
  } else if (concepts.length > 1) {
    // Pick only if exactly one concept contains a PS5 product that the game page itself links to.
    const ov = overrides[g.slug];
    const ps5Links = (ov?.productIds ?? products).filter((id) => /-PPSA\d/.test(id));
    const hits: { id: string; gql: GqlProduct[] }[] = [];
    if (ps5Links.length) {
      for (const id of concepts) {
        const gql = await fetchProducts(page, id);
        if (gql?.some((p) => ps5Links.includes(p.id) && p.platforms?.includes("PS5"))) hits.push({ id, gql });
      }
    }
    if (ov && hits.length === 0) {
      // The owner-checked product is in none of the concepts Sony's page links: take the concept the store's product page itself names,
      // and only if that concept really lists the product.
      const found: { id: string; gql: GqlProduct[] }[] = [];
      for (const pid of ps5Links) {
        for (const id of await conceptsOfProductPage(page, pid)) {
          const gql = await fetchProducts(page, id);
          if (gql?.some((p) => p.id === pid) && !found.some((h) => h.id === id)) found.push({ id, gql });
        }
      }
      if (found.length === 1) {
        conceptId = found[0].id;
        preFetched = found[0].gql;
        idMethod = "owner-product-link";
        pickNote = `สินค้าที่บอสตรวจให้ (${ov.verifiedBy}) ไม่อยู่ใน concept ที่หน้า Sony ลิงก์ (${concepts.join(", ")}) – ใช้ concept ${conceptId} ที่หน้าสินค้าในร้านระบุและมีสินค้านี้จริง`;
      }
    }
    if (conceptId === null && hits.length !== 1) return miss("ambiguous", `หน้า Sony มี conceptId หลายตัว: ${concepts.join(", ")}${ov ? ` (ลิงก์สินค้าที่บอสให้ ${(ov.productIds ?? []).join(", ")} ตรงกับ ${hits.length} concept)` : ""}`, null, idMethod);
    if (conceptId === null) {
      conceptId = hits[0].id;
      preFetched = hits[0].gql;
      idMethod = ov ? "owner-product-link" : "page-conceptId+product";
      pickNote = `หน้า Sony มี conceptId ${concepts.join(", ")} – เลือก ${conceptId} เพราะเป็น concept เดียวที่มีสินค้า PS5 ตรงกับลิงก์สินค้า${ov ? `ที่บอสตรวจให้ (${ov.verifiedBy})` : "ในหน้า Sony"} (${ps5Links.join(", ")})`;
    }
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
  // PS Plus for online play: only from the store's own text on the concept page we just opened (null = the store says nothing).
  const onConceptPage = page.url().includes(`/concept/${conceptId}`);
  const psPlusText = onConceptPage ? await page.evaluate(() => document.getElementById("__NEXT_DATA__")?.textContent ?? "").catch(() => "") : "";
  const extra = onlinePsPlusFromNextData(psPlusText, gql.map((p) => p.id)) ? { onlinePsPlusRequired: true as const } : {};
  const main = editions[0];
  const mainProduct = gql.find((p) => p.id === main.productId) ?? gql[0];
  const image = coverOf(mainProduct);
  const media = mediaOf(gql, mainProduct, checkedAt);
  if (!main.platforms.includes("PS5")) return { ...base, conceptId, editions, status: "no-price", note: "ไม่มี edition ที่ลง PS5 ใน concept นี้", image, idMethod, media, ...extra };
  if (!main.price) {
    const status: Status = foreignCurrency ? "not-thb" : "no-price";
    const note = foreignCurrency ? `ราคาไม่ใช่บาท (${foreignCurrency}) จึงไม่เก็บ` : "ร้านไม่แสดงราคาซื้อขาดของ edition หลัก (มีแต่ trial/demo หรือราคาสมาชิก PS Plus – ไม่เดาเป็นราคาปกติ)";
    return { ...base, conceptId, editions, status, note, image, idMethod, media, ...extra };
  }
  const standardPs5 = gql.filter((p) => p.edition?.type === "STANDARD" && p.platforms?.includes("PS5")).length;
  const note = [pickNote, standardPs5 > 1 ? `มี Standard ที่ลง PS5 ${standardPs5} รายการ – ใช้ตัวแรกตามลำดับของร้านเป็นราคาหลัก` : null].filter(Boolean).join(" | ") || null;
  return { ...base, conceptId, editions, status: "ok", note, image, idMethod, media, ...extra };
}

/** The main record + the owner-checked add-ons (product pages). An add-on that cannot be read is skipped and reported in the note. */
async function importGame(page: Page, g: Game, checkedAt: string): Promise<GameRecord> {
  const rec = await importMain(page, g, checkedAt);
  const ids = overrides[g.slug]?.addons;
  if (!ids?.length || rec.editions.length === 0) return rec;
  const addons: Edition[] = [];
  const missed: string[] = [];
  for (const id of ids) {
    const p = await fetchProductPage(page, id);
    if (p) addons.push(addonFromProduct(p));
    else missed.push(id);
  }
  const note = [rec.note, missed.length ? `อ่านหน้าสินค้าภาคเสริมไม่ได้: ${missed.join(", ")}` : null].filter(Boolean).join(" | ") || null;
  return { ...rec, addons, note };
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
    .map((r) => ({ ...r, idMethod: undefined, media: undefined })); // JSON.stringify drops undefined
  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(out, null, 2) + "\n");
  // Gallery media: refreshed when the store gave some, otherwise the old entry stays (keep rule, #83).
  const media: MediaFile = existsSync(MEDIA_FILE) ? (JSON.parse(readFileSync(MEDIA_FILE, "utf8")) as MediaFile) : {};
  for (const r of results) if (r.media) media[r.slug] = r.media;
  const keptMedia: MediaFile = {};
  for (const g of all) if (media[g.slug]) keptMedia[g.slug] = media[g.slug];
  writeFileSync(MEDIA_FILE, JSON.stringify(keptMedia, null, 2) + "\n");
  for (const r of results) if (r.media) console.log(`media ${r.slug}: ${r.media.items.filter((i) => i.type === "image").length} images, ${r.media.items.filter((i) => i.type === "video").length} videos | e.g. ${r.media.items[0].type === "video" ? r.media.items[0].src : r.media.items[0].url}`);

  // Report
  console.log("\nslug | conceptId | edition หลัก | ราคา | psPlus | status | วิธีหา id");
  for (const r of results) {
    const m = r.editions[0];
    const p = m?.price;
    const price = !p ? "-" : p.kind === "free" ? "ฟรี" : p.regular ? `${p.amount} (ปกติ ${p.regular}, -${p.discountPercent}%)` : `${p.amount}`;
    console.log([r.slug, r.conceptId ?? "-", m ? `${m.name} [${m.platforms.join("/")}]` : "-", price, m?.psPlus.join(",") || "-", r.status, r.idMethod ?? "-", r.image?.url ?? "no image"].join(" | "));
    if (r.note) console.log(`    note: ${r.note}`);
    if (r.onlinePsPlusRequired) console.log("    onlinePsPlusRequired: true (from the store's text)");
    for (const a of r.addons ?? []) console.log(`    add-on: ${a.name} [${a.platforms.join("/")}] ${a.price ? (a.price.kind === "free" ? "ฟรี" : `${a.price.amount}${a.price.regular ? ` (ปกติ ${a.price.regular}, -${a.price.discountPercent}%, ถึง ${a.price.saleEndsAt ?? "-"})` : ""}`) : "ไม่มีราคา"} | ${a.productId} | ${a.image?.url ?? "no image"}`);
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
