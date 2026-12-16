// Disc prices from Sony Store Thailand (store.sony.co.th, a Shopify shop). Only the URLs the owner lists are read.
// Run: npm run import:sony-store-th
// Input : src/data/sony-store-th/urls.txt   (one product URL per line; blank lines and "#" lines are skipped)
// Output: src/data/sony-store-th/discs.json
// Reads the product page's JSON-LD (name, price, availability) and the model code in the name, e.g. ECAS-00026E.
// `format` is ALWAYS "disc-unverified": the shop page does not prove it is a disc, so a human confirms later.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bangkokDate, normalizeName, sleep, UA, DELAY_MS } from "./lib/eshop-th.ts";

type Status = "ok" | "not-found" | "no-price" | "not-thb" | "error";
type Disc = {
  url: string;
  productName: string | null;
  modelCode: string | null;
  format: "disc-unverified";
  price: { amount: number; currency: "THB"; note: string } | null;
  soldOut: boolean | null;
  matchedSlug: string | null;
  status: Status;
  note: string | null;
  checkedAt: string;
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const URLS_FILE = join(ROOT, "src", "data", "sony-store-th", "urls.txt");
const OUT_FILE = join(ROOT, "src", "data", "sony-store-th", "discs.json");
const GAMES_FILE = join(ROOT, "src", "data", "playstation-th", "ps5-games.json");
const URL_RE = /^https:\/\/store\.sony\.co\.th\/products\/[A-Za-z0-9._~%-]+\/?(?:\?[^\s#]*)?(?:#\S*)?$/;

// A line is "URL" or "URL slug" – the optional slug (from keykura.com/games/<slug>) links the disc
// to a game by hand when the names differ (e.g. Sony TH uses a Thai title for the game).
function readUrls(text: string): { url: string; slug: string | null }[] {
  const out = new Map<string, string | null>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const [url, slug] = line.split(/\s+/);
    out.set(url, slug ?? null);
  }
  return [...out].map(([url, slug]) => ({ url, slug }));
}

/** Name without "PlayStation®5"/"PS5" at the front, the "(ECAS-…)" model code, and ™®. */
function cleanName(name: string): string {
  return name
    .replace(/\(\s*[A-Z]{3,5}-\d{4,6}[A-Z]?\s*\)/g, " ")
    .replace(/[™®©]/g, "")
    .replace(/^\s*(?:playstation\s*5|ps\s*5)\b[\s:–—-]*/i, "");
}

type Offer = { price?: string | number; priceCurrency?: string; availability?: string };
type LdProduct = { "@type"?: string; name?: string; offers?: Offer | Offer[] };

function jsonLdProduct(html: string): LdProduct | null {
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const v = JSON.parse(m[1]) as LdProduct | LdProduct[];
      const hit = (Array.isArray(v) ? v : [v]).find((x) => x["@type"] === "Product");
      if (hit) return hit;
    } catch {
      /* not valid JSON: try the next block */
    }
  }
  return null;
}

async function readPage(url: string, manualSlug: string | null, games: { slug: string; title: string }[], checkedAt: string): Promise<Disc> {
  const base: Disc = { url, productName: null, modelCode: null, format: "disc-unverified", price: null, soldOut: null, matchedSlug: null, status: "error", note: null, checkedAt };
  if (!URL_RE.test(url)) return { ...base, note: "ลิงก์ไม่ใช่ https://store.sony.co.th/products/..." };
  const res = await fetch(url, { headers: { "user-agent": UA, "accept-language": "en-TH,en;q=0.9" } });
  if (res.status === 404) return { ...base, status: "not-found", note: "ไม่พบหน้า (404)" };
  if (!res.ok) return { ...base, note: `HTTP ${res.status}` };
  const html = await res.text();
  const p = jsonLdProduct(html);
  if (!p?.name) return { ...base, status: "not-found", note: "ไม่พบข้อมูลสินค้า (JSON-LD) ในหน้านี้" };

  const productName = p.name.replace(/\s+/g, " ").trim();
  const modelCode = productName.match(/\(\s*([A-Z]{3,5}-\d{4,6}[A-Z]?)\s*\)/)?.[1] ?? null;
  const offer = Array.isArray(p.offers) ? p.offers[0] : p.offers;
  const availability = offer?.availability ?? "";
  const soldOut = availability ? !/InStock|PreOrder|LimitedAvailability/i.test(availability) : null;

  // Exact match on the normalised name only; two games with the same name = not clear = null.
  const want = normalizeName(cleanName(productName));
  const hits = want ? games.filter((g) => normalizeName(cleanName(g.title)) === want) : [];
  const manualOk = manualSlug !== null && games.some((g) => g.slug === manualSlug);
  const matchedSlug = manualOk ? manualSlug : hits.length === 1 ? hits[0].slug : null;

  const out: Disc = { ...base, productName, modelCode, soldOut, matchedSlug, status: "ok" };
  const notes: string[] = [];
  if (manualOk) notes.push("จับคู่เกมด้วย slug ที่ใส่เองใน urls.txt");
  if (manualSlug !== null && !manualOk) notes.push(`slug "${manualSlug}" ไม่มีในรายชื่อเกม PS5 จึงไม่ใช้`);
  if (hits.length > 1) notes.push(`ชื่อตรงกับเกมหลายรายการ (${hits.map((h) => h.slug).join(", ")}) จึงไม่จับคู่`);
  if (!modelCode) notes.push("ไม่พบรหัสรุ่นในชื่อสินค้า");

  const amount = offer?.price === undefined ? NaN : Number(String(offer.price).replace(/,/g, ""));
  if (offer?.priceCurrency && offer.priceCurrency !== "THB") {
    out.status = "not-thb";
    notes.push(`สกุลเงิน ${offer.priceCurrency} ไม่ใช่บาท`);
  } else if (!Number.isFinite(amount) || amount <= 0) {
    out.status = "no-price";
    notes.push("หน้าไม่แสดงราคา");
  } else {
    const rrp = /Suggested Retail Price|ราคาขายปลีกแนะนำ/i.test(html);
    out.price = { amount, currency: "THB", note: rrp ? "ราคาขายปลีกแนะนำ (Suggested Retail Price) รวม VAT ตามที่หน้าระบุ" : "ราคาที่แสดงบนหน้าสินค้า" };
  }
  out.note = notes.length ? notes.join("; ") : null;
  return out;
}

async function main() {
  if (!existsSync(URLS_FILE)) throw new Error(`missing ${URLS_FILE}`);
  const urls = readUrls(readFileSync(URLS_FILE, "utf8"));
  const games = JSON.parse(readFileSync(GAMES_FILE, "utf8")) as { slug: string; title: string }[];
  const checkedAt = bangkokDate();
  const out: Disc[] = [];
  for (const [i, { url, slug }] of urls.entries()) {
    if (i > 0) await sleep(DELAY_MS);
    try {
      out.push(await readPage(url, slug, games, checkedAt));
    } catch (e) {
      out.push({ url, productName: null, modelCode: null, format: "disc-unverified", price: null, soldOut: null, matchedSlug: null, status: "error", note: (e as Error).message, checkedAt });
    }
  }
  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(out, null, 2) + "\n");
  for (const d of out) {
    console.log(`${d.status} | ${d.modelCode ?? "-"} | ${d.productName ?? "-"} | ${d.price ? d.price.amount + " THB" : "-"} | soldOut=${d.soldOut} | slug=${d.matchedSlug ?? "-"} | ${d.url}${d.note ? "\n    note: " + d.note : ""}`);
  }
  console.log(`\nurls: ${urls.length}, ok: ${out.filter((d) => d.status === "ok").length}, matched to a game: ${out.filter((d) => d.matchedSlug).length}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
