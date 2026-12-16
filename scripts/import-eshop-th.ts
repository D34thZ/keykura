// Reads Thai-baht prices of Switch 2 Edition upgrade packs (and the main game) from Nintendo's own Thai endpoints.
// Run: npm run import:eshop-th [-- --limit N] [-- --ec-fallback]   (needs `npx playwright install chromium` once)
//
// Where the data comes from (all public, no login, no proxy):
//  1. Title nsuid of each Edition: card links on the official lineup page (nintendo.com/th, rendered with Playwright).
//  2. Upgrade-pack nsuid: the Thai catalogue search that nintendo.com/th itself calls
//     (https://search.nintendo.jp/nintendo_soft_th/search.json). Packs are matched to an Edition by an exactly equal
//     normalised product name. 0 matches -> not-found, >1 -> ambiguous (id = null, never a guess).
//  3. Prices: https://api.ec.nintendo.com/v1/price?country=TH (THB). The id must not come back "not_found".
// --ec-fallback: when step 2 finds nothing, open ec.nintendo.com/TH/th/titles/<id> and read the /aocs/ links. That
// store blocks visitors outside Thailand (error 9001-1633); we report it and never try to get around it.
import { chromium, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type Price =
  | { kind: "free" }
  | {
      kind: "paid";
      amount: number;
      currency: "THB";
      regular: number | null;
      discountPercent: number | null;
      saleEndsAt: string | null;
    };
type Status = "ok" | "not-found" | "ambiguous" | "no-price" | "not-thb";
type Priced = { price: Price | null; status: Status; note: string | null };
type Rec = {
  editionSlug: string;
  titleNsuid: string | null;
  upgradeNsuid: string | null;
  productName: string | null;
  idMethod: "catalogue-search" | "ec-title-page" | null;
  price: Price | null;
  freeWithNso: boolean | null; // not exposed by the sources used -> always null (unknown)
  gamePrice: Priced | null;
  status: Status;
  note: string | null;
  sourceUrl: string | null; // price API url of the upgrade pack
  pageUrl: string | null; // nintendo.com/th detail page of the game
  checkedAt: string;
};
type Edition = { slug: string; title: string };
type CatalogueItem = { nsuid: string; title: string; sform?: string };
type ApiPrice = {
  title_id: number;
  sales_status: string;
  regular_price?: { currency: string; raw_value: string };
  discount_price?: { currency: string; raw_value: string; end_datetime?: string };
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const EDITIONS_FILE = join(ROOT, "src", "data", "nintendo-th", "switch2-editions.json");
const OUT_FILE = join(ROOT, "src", "data", "eshop-th", "upgrade-packs.json");
const LINEUP = "https://www.nintendo.com/th/games/switch2/lineup/index.html?category=edition";
const DETAIL = "https://www.nintendo.com/th/games/detail.html?id=";
const SEARCH = "https://search.nintendo.jp/nintendo_soft_th/search.json";
const PRICE_API = "https://api.ec.nintendo.com/v1/price?country=TH&lang=th&ids=";
const EC = "https://ec.nintendo.com/TH/th";
const UA = "Keykura-importer/1.0 (+https://github.com/D34thZ/keykura)";
const DELAY_MS = 1600; // >= 1.5 s between requests to the same kind of page

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
class GeoBlocked extends Error {}

/** Drops the edition / upgrade-pack wording, ™®, accents, case and punctuation so two names can be compared. */
export function normalizeTitle(title: string): string {
  return title
    .replace(/[™®©]/g, "")
    .replace(/[\s–—-]*nintendo switch\s*2\s*edition.*$/i, "")
    .replace(/[\s–—-]*upgrade\s*pack.*$/i, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9ก-๙]+/g, " ")
    .trim();
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return (await res.json()) as T;
}

/** Method 1: Edition title -> title nsuid(s) from the lineup page cards. */
async function lineupIds(page: Page): Promise<Map<string, string[]>> {
  await page.goto(LINEUP, { waitUntil: "domcontentloaded", timeout: 60_000 });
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
  const map = new Map<string, string[]>();
  for (const c of cards) {
    const id = c.href.match(/id=(\d{14})/)?.[1];
    if (!id || !c.title) continue;
    const key = normalizeTitle(c.title);
    map.set(key, [...new Set([...(map.get(key) ?? []), id])]);
  }
  return map;
}

/** Method 2: every upgrade pack the Thai catalogue lists, grouped by normalised game name. */
async function packIndex(): Promise<Map<string, CatalogueItem[]>> {
  const map = new Map<string, CatalogueItem[]>();
  const seen = new Set<string>();
  for (let pageNo = 1; pageNo <= 10; pageNo++) {
    const d = await getJson<{ result: { total: number; items: { nsuid: string; title: string; sform?: string }[] } }>(
      `${SEARCH}?q=${encodeURIComponent("upgrade pack")}&limit=100&page=${pageNo}&opt_sshow=1`,
    );
    for (const it of d.result.items) {
      if (!/upgrade\s*pack/i.test(it.title) || !/switch\s*(™\s*)?2\s*edition/i.test(it.title) || seen.has(it.nsuid)) continue;
      seen.add(it.nsuid);
      const key = normalizeTitle(it.title);
      map.set(key, [...(map.get(key) ?? []), { nsuid: it.nsuid, title: it.title.trim(), sform: it.sform }]);
    }
    if (pageNo * 100 >= d.result.total) break;
  }
  return map;
}

function toPrice(p: ApiPrice | undefined): Priced & { found: boolean } {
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

async function fetchPrices(ids: string[]): Promise<Map<string, ApiPrice>> {
  const out = new Map<string, ApiPrice>();
  const uniq = [...new Set(ids)];
  for (let i = 0; i < uniq.length; i += 50) {
    await sleep(500);
    const d = await getJson<{ prices: ApiPrice[] }>(PRICE_API + uniq.slice(i, i + 50).join(","));
    for (const p of d.prices) out.set(String(p.title_id), p);
  }
  return out;
}

/** Fallback (only reachable from Thailand): title page on the store links to /aocs/<nsuid>. */
async function ecAocs(page: Page, titleId: string): Promise<string[]> {
  await sleep(DELAY_MS);
  const url = `${EC}/titles/${titleId}`;
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(4000);
  const text = await page.locator("body").innerText();
  if (/9001-1633|cannot be used in your country/i.test(text)) {
    throw new GeoBlocked(`ec.nintendo.com refused the request (Error 9001-1633, outside Thailand): ${url}`);
  }
  const hrefs = await page.locator("a[href*='/aocs/']").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  return [...new Set(hrefs.map((h) => h.match(/\/aocs\/(\d+)/)?.[1]).filter((x): x is string => !!x))];
}

async function main() {
  const li = process.argv.indexOf("--limit");
  const limit = li >= 0 ? Number(process.argv[li + 1]) : Infinity;
  if (!(limit > 0)) throw new Error("--limit needs a positive number");
  const useEc = process.argv.includes("--ec-fallback");
  const checkedAt = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" }); // YYYY-MM-DD, Thai time
  const editions = (JSON.parse(readFileSync(EDITIONS_FILE, "utf8")) as Edition[]).slice(0, limit);

  const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  let titleIds: Map<string, string[]>;
  let ecPage: Page | null = null;
  try {
    const ctx = await browser.newContext({ userAgent: UA, locale: "th-TH" });
    const page = await ctx.newPage();
    titleIds = await lineupIds(page);
    if (useEc) ecPage = page;
    const packs = await packIndex();
    console.log(`lineup: ${titleIds.size} editions with a title id; catalogue: ${packs.size} upgrade-pack names`);

    const recs: Rec[] = [];
    let ecBlocked: string | null = null;
    for (const e of editions) {
      const key = normalizeTitle(e.title);
      const ids = titleIds.get(key) ?? [];
      const titleNsuid = ids.length === 1 ? ids[0] : null;
      const rec: Rec = {
        editionSlug: e.slug, titleNsuid, upgradeNsuid: null, productName: null, idMethod: null, price: null,
        freeWithNso: null, gamePrice: null, status: "not-found", note: null, sourceUrl: null,
        pageUrl: titleNsuid ? DETAIL + titleNsuid : null, checkedAt,
      };
      if (ids.length > 1) rec.note = "ชื่อบนหน้า lineup ตรงกับหลาย title id";
      else if (!titleNsuid) rec.note = "ไม่พบ title id บนหน้า lineup";

      const found = packs.get(key) ?? [];
      if (found.length === 1) {
        rec.upgradeNsuid = found[0].nsuid;
        rec.productName = found[0].title;
        rec.idMethod = "catalogue-search";
      } else if (found.length > 1) {
        rec.status = "ambiguous";
        rec.note = `แคตตาล็อกมีแพ็กอัปเกรดชื่อตรงกัน ${found.length} รายการ (${found.map((f) => f.nsuid).join(", ")}) ไม่จับคู่`;
      } else if (ecPage && titleNsuid && !ecBlocked) {
        try {
          const aocs = await ecAocs(ecPage, titleNsuid);
          if (aocs.length === 1) {
            rec.upgradeNsuid = aocs[0];
            rec.idMethod = "ec-title-page";
          } else if (aocs.length > 1) {
            rec.status = "ambiguous";
            rec.note = `หน้า title บนร้านมีลิงก์ aocs ${aocs.length} รายการ ไม่จับคู่`;
          }
        } catch (err) {
          if (err instanceof GeoBlocked) ecBlocked = err.message;
          else throw err;
        }
      }
      if (!rec.upgradeNsuid && rec.status === "not-found" && !rec.note) {
        rec.note = ecBlocked ? "ไม่พบในแคตตาล็อก; fallback ร้าน eShop ถูกบล็อก" : "ไม่พบแพ็กอัปเกรดชื่อตรงกันในแคตตาล็อกไทย";
      }
      recs.push(rec);
    }
    if (ecBlocked) console.warn(`NOTE: ${ecBlocked}`);

    const prices = await fetchPrices(recs.flatMap((r) => [r.upgradeNsuid, r.titleNsuid]).filter((x): x is string => !!x));
    for (const r of recs) {
      if (r.titleNsuid) {
        const g = toPrice(prices.get(r.titleNsuid));
        r.gamePrice = { price: g.price, status: g.status, note: g.note };
      }
      if (!r.upgradeNsuid) continue;
      const u = toPrice(prices.get(r.upgradeNsuid));
      if (!u.found) {
        // id must be known to the Thai price API, otherwise it is not a Thai id
        r.note = `id ${r.upgradeNsuid} ไม่พบใน price API ไทย ไม่ใช้`;
        r.upgradeNsuid = null;
        r.productName = null;
        r.idMethod = null;
        r.status = "not-found";
        continue;
      }
      r.price = u.price;
      r.status = u.status;
      r.note = u.note;
      r.sourceUrl = PRICE_API + r.upgradeNsuid;
    }

    mkdirSync(dirname(OUT_FILE), { recursive: true });
    writeFileSync(OUT_FILE, JSON.stringify(recs, null, 2) + "\n");
    const by = (s: Status) => recs.filter((r) => r.status === s).length;
    console.log(`checked ${recs.length} editions: ok ${by("ok")}, not-found ${by("not-found")}, ambiguous ${by("ambiguous")}, no-price ${by("no-price")}, not-thb ${by("not-thb")}`);
    console.log(`upgrade packs: free ${recs.filter((r) => r.price?.kind === "free").length}, paid ${recs.filter((r) => r.price?.kind === "paid").length}`);
    const fmt = (p: Price | null | undefined) => (!p ? "-" : p.kind === "free" ? "free" : `${p.amount}${p.regular ? ` (was ${p.regular})` : ""}`);
    console.log("editionSlug\ttitleNsuid\tupgradeNsuid\tupgrade THB\tgame THB\tstatus\tmethod");
    for (const r of recs) {
      console.log([r.editionSlug, r.titleNsuid ?? "-", r.upgradeNsuid ?? "-", fmt(r.price), fmt(r.gamePrice?.price), r.status + (r.note ? ` (${r.note})` : ""), r.idMethod ?? "-"].join("\t"));
    }
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
