// Reads Thai-baht prices of the "Nintendo Switch 2 Edition upgrade pack" from the Thai Nintendo eShop web store.
// Run: npm run import:eshop-th [-- --limit N]   (needs `npx playwright install chromium` once)
// Only what the page shows is stored. Not THB -> "not-thb" and no price (never convert). Unclear match -> null (never guess).
// ec.nintendo.com blocks visitors outside Thailand (error 9001-1633). We report that and stop; we do not work around it.
import { chromium, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type Price =
  | { kind: "free" }
  | { kind: "paid"; amount: number; currency: "THB"; regular: number | null; discountPercent: number | null };
type Status = "ok" | "not-found" | "ambiguous" | "no-price" | "not-thb";
type Record = {
  editionSlug: string;
  upgradeNsuid: string | null;
  productName: string | null;
  price: Price | null;
  freeWithNso: boolean | null;
  status: Status;
  note: string | null;
  sourceUrl: string | null;
  checkedAt: string;
};
type Edition = { slug: string; title: string };

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const EDITIONS_FILE = join(ROOT, "src", "data", "nintendo-th", "switch2-editions.json");
const OUT_FILE = join(ROOT, "src", "data", "eshop-th", "upgrade-packs.json");
const LINEUP = "https://www.nintendo.com/th/games/switch2/lineup/index.html?category=edition";
const EC = "https://ec.nintendo.com/TH/th";
const UA = "Keykura-importer/1.0 (+https://github.com/D34thZ/keykura)";
const DELAY_MS = 1600; // >= 1.5 s between page loads

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class GeoBlocked extends Error {}

/** Same normalisation idea as import-upgrade-prices.ts: drop edition suffix, ™®, accents, case, punctuation. */
export function normalizeTitle(title: string): string {
  return title
    .replace(/[™®©]/g, "")
    .replace(/\s[–—-]\s*Nintendo Switch 2 Edition.*$/i, "")
    .replace(/\s+Nintendo Switch 2 Edition.*$/i, "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9ก-๙]+/g, " ")
    .trim();
}

async function load(page: Page, url: string) {
  await sleep(DELAY_MS);
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(4000); // the store renders client-side
  const text = await page.locator("body").innerText();
  if (/9001-1633|cannot be used in your country/i.test(text)) {
    throw new GeoBlocked(`ec.nintendo.com refused the request (Error 9001-1633, outside Thailand): ${url}`);
  }
  return text;
}

/** Edition title -> title nsuid, from the card links on the official lineup page (method 1). */
async function lineupIds(page: Page): Promise<Map<string, string[]>> {
  await page.goto(LINEUP, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(6000);
  const cards = await page.locator("a[href*='detail.html?id=']").evaluateAll((as) =>
    as.map((a) => ({ href: (a as HTMLAnchorElement).href, text: (a as HTMLElement).innerText })),
  );
  const map = new Map<string, string[]>();
  for (const c of cards) {
    const id = c.href.match(/id=(\d{14})/)?.[1];
    if (!id) continue;
    const title = c.text.split("\n").map((s) => s.trim()).filter(Boolean).find((s) => !/^เกมแบบ/.test(s));
    if (!title) continue;
    const key = normalizeTitle(title);
    map.set(key, [...new Set([...(map.get(key) ?? []), id])]);
  }
  return map;
}

/** Method 2: the title page on the store links to its upgrade pack (/aocs/<nsuid>). */
async function findAocs(page: Page, titleId: string): Promise<{ ids: string[]; text: string }> {
  const text = await load(page, `${EC}/titles/${titleId}`);
  const hrefs = await page.locator("a[href*='/aocs/']").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  const ids = [...new Set(hrefs.map((h) => h.match(/\/aocs\/(\d+)/)?.[1]).filter((x): x is string => !!x))];
  return { ids, text };
}

const num = (s: string) => Number(s.replace(/,/g, ""));

/** Reads the price block of an /aocs/ page. Only what is displayed. */
export function parsePrice(text: string): { status: Status; price: Price | null; freeWithNso: boolean | null; note: string | null } {
  const freeWithNso = /Expansion Pack/i.test(text) && /(ฟรี|free)/i.test(text) ? true : null;
  const baht = [...text.matchAll(/(?:฿|THB|บาท)\s*([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s*(?:฿|THB|บาท)/g)].map((m) => num(m[1] ?? m[2]));
  if (baht.length === 0) {
    if (/(US\$|\$|USD|€|¥|£)\s*\d|\d\s*(USD|EUR|JPY)/.test(text)) {
      return { status: "not-thb", price: null, freeWithNso: null, note: "หน้าแสดงราคาไม่ใช่เงินบาท" };
    }
    if (/^\s*(ฟรี|free)\s*$/im.test(text)) return { status: "ok", price: { kind: "free" }, freeWithNso, note: null };
    return { status: "no-price", price: null, freeWithNso, note: "ไม่พบราคาบนหน้า" };
  }
  const pct = text.match(/-?\s*(\d{1,2})\s*%/)?.[1];
  const amount = Math.min(...baht);
  const regular = baht.length > 1 ? Math.max(...baht) : null;
  return {
    status: "ok",
    price: { kind: "paid", amount, currency: "THB", regular, discountPercent: regular && pct ? Number(pct) : null },
    freeWithNso,
    note: null,
  };
}

async function readPack(page: Page, nsuid: string): Promise<Pick<Record, "productName" | "price" | "freeWithNso" | "status" | "note" | "sourceUrl">> {
  const sourceUrl = `${EC}/aocs/${nsuid}`;
  const text = await load(page, sourceUrl);
  const productName = (await page.locator("h1").first().innerText().catch(() => "")).trim() || null;
  const p = parsePrice(text);
  return { productName, sourceUrl, ...p };
}

async function main() {
  const li = process.argv.indexOf("--limit");
  const limit = li >= 0 ? Number(process.argv[li + 1]) : Infinity;
  if (!(limit > 0)) throw new Error("--limit needs a positive number");
  // YYYY-MM-DD in Thai time
  const checkedAt = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
  const editions = (JSON.parse(readFileSync(EDITIONS_FILE, "utf8")) as Edition[]).slice(0, limit);

  const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  const records: Record[] = [];
  let blocked: string | null = null;
  try {
    const ctx = await browser.newContext({ userAgent: UA, locale: "th-TH" });
    const page = await ctx.newPage();
    const ids = await lineupIds(page);
    console.log(`lineup page: ${ids.size} editions with a title id`);

    for (const e of editions) {
      const base = { editionSlug: e.slug, upgradeNsuid: null, productName: null, price: null, freeWithNso: null, sourceUrl: null, checkedAt };
      const titleIds = ids.get(normalizeTitle(e.title)) ?? [];
      if (titleIds.length !== 1) {
        records.push({ ...base, status: titleIds.length ? "ambiguous" : "not-found", note: titleIds.length ? "ชื่อบนหน้า lineup ตรงกับหลาย title id" : "ไม่พบ title id บนหน้า lineup" });
        continue;
      }
      try {
        const { ids: aocs } = await findAocs(page, titleIds[0]);
        if (aocs.length !== 1) {
          records.push({ ...base, sourceUrl: `${EC}/titles/${titleIds[0]}`, status: aocs.length ? "ambiguous" : "not-found", note: aocs.length ? `พบแพ็กอัปเกรด ${aocs.length} รายการ ไม่จับคู่` : "หน้า title ไม่มีลิงก์แพ็กอัปเกรด (aocs)" });
          continue;
        }
        records.push({ ...base, upgradeNsuid: aocs[0], ...(await readPack(page, aocs[0])) });
      } catch (err) {
        if (err instanceof GeoBlocked) { blocked = err.message; break; }
        records.push({ ...base, status: "not-found", note: `โหลดหน้าไม่ได้: ${(err as Error).message.split("\n")[0]}` });
      }
    }
  } finally {
    await browser.close();
  }

  if (blocked) {
    console.error(`BLOCKED: ${blocked}\nNo file written. Run this from an environment that can reach the Thai store normally.`);
    process.exitCode = 1;
    return;
  }

  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(records, null, 2) + "\n");
  const by = (s: Status) => records.filter((r) => r.status === s).length;
  console.log(`checked ${records.length} editions: ok ${by("ok")}, not-found ${by("not-found")}, ambiguous ${by("ambiguous")}, no-price ${by("no-price")}, not-thb ${by("not-thb")}`);
  console.log(`free ${records.filter((r) => r.price?.kind === "free").length}, paid ${records.filter((r) => r.price?.kind === "paid").length}`);
  for (const r of records) console.log(`${r.editionSlug}\t${r.upgradeNsuid ?? "-"}\t${r.productName ?? "-"}\t${r.price ? (r.price.kind === "free" ? "free" : `${r.price.amount} THB`) : "-"}\t${r.status}${r.note ? ` (${r.note})` : ""}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
