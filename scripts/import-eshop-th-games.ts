// Reads Thai-baht prices of the Switch 2 games listed in src/data/nintendo-th/switch2-games.json from Nintendo's Thai endpoints.
// Run: npm run import:eshop-th-games [-- --limit N]   (needs `npx playwright install chromium` once)
//
//  1. Title nsuid: card links (detail.html?id=) on the official lineup page category=soft (rendered with Playwright).
//     A game matches a card only when the normalised names are exactly equal. 0 cards -> not-found, >1 -> ambiguous.
//  2. Price: https://api.ec.nintendo.com/v1/price?country=TH (THB). Id unknown to the API -> not-found (nsuid = null).
// Nothing is guessed: no price = null, never converted from another currency.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DETAIL, PRICE_API, UA, bangkokDate, fetchPrices, groupCards, lineupCards, normalizeName, toPrice, type Price } from "./lib/eshop-th.ts";

type Status = "ok" | "not-found" | "ambiguous" | "not-on-sale" | "not-thb";
type Rec = {
  slug: string;
  nsuid: string | null;
  price: Price | null;
  salesStatus: string | null;
  status: Status;
  note: string | null;
  sourceUrl: string | null;
  pageUrl: string | null;
  checkedAt: string;
};
type Game = { slug: string; title: string; bundle?: boolean };

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const GAMES_FILE = join(ROOT, "src", "data", "nintendo-th", "switch2-games.json");
const OUT_FILE = join(ROOT, "src", "data", "eshop-th", "games.json");

async function main() {
  const li = process.argv.indexOf("--limit");
  const limit = li >= 0 ? Number(process.argv[li + 1]) : Infinity;
  if (!(limit > 0)) throw new Error("--limit needs a positive number");
  const checkedAt = bangkokDate();
  const games = (JSON.parse(readFileSync(GAMES_FILE, "utf8")) as Game[]).slice(0, limit);

  const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  let cardIds: Map<string, string[]>;
  try {
    const ctx = await browser.newContext({ userAgent: UA, locale: "th-TH" });
    cardIds = groupCards(await lineupCards(await ctx.newPage(), "soft"), normalizeName);
  } finally {
    await browser.close();
  }
  console.log(`lineup (soft): ${cardIds.size} distinct names`);

  const recs: Rec[] = games.map((g) => {
    const ids = cardIds.get(normalizeName(g.title)) ?? [];
    const nsuid = ids.length === 1 ? ids[0] : null;
    const rec: Rec = { slug: g.slug, nsuid, price: null, salesStatus: null, status: "not-found", note: null, sourceUrl: null, pageUrl: nsuid ? DETAIL + nsuid : null, checkedAt };
    if (ids.length > 1) {
      rec.status = "ambiguous";
      rec.note = `ชื่อตรงกับการ์ดบนหน้า lineup ${ids.length} ใบ (${ids.join(", ")}) ไม่จับคู่`;
    } else if (!nsuid) {
      rec.note = g.bundle ? "ชุดรวม/bundle ไม่มีหน้า detail บนหน้า lineup" : "ไม่พบการ์ดชื่อตรงกันบนหน้า lineup";
    }
    return rec;
  });

  const { prices } = await fetchPrices(recs.map((r) => r.nsuid).filter((x): x is string => !!x));
  for (const r of recs) {
    if (!r.nsuid) continue;
    const api = prices.get(r.nsuid);
    const p = toPrice(api);
    if (!p.found) {
      r.note = `id ${r.nsuid} ไม่พบใน price API ไทย ไม่ใช้`;
      r.salesStatus = api?.sales_status ?? "not_found";
      r.nsuid = null;
      r.pageUrl = null;
      continue;
    }
    r.salesStatus = api!.sales_status;
    r.sourceUrl = PRICE_API + r.nsuid;
    r.price = p.price;
    r.note = p.note;
    r.status = p.status === "no-price" ? "not-on-sale" : p.status === "not-found" ? "not-found" : p.status;
  }

  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(recs, null, 2) + "\n");

  const by = (s: Status) => recs.filter((r) => r.status === s).length;
  console.log(`checked ${recs.length} games: ok ${by("ok")}, not-found ${by("not-found")}, ambiguous ${by("ambiguous")}, not-on-sale ${by("not-on-sale")}, not-thb ${by("not-thb")}`);
  const paid = recs.filter((r) => r.price?.kind === "paid");
  console.log(`free ${recs.filter((r) => r.price?.kind === "free").length}, paid ${paid.length}, on sale ${paid.filter((r) => r.price?.kind === "paid" && r.price.regular !== null).length}`);
  const fmt = (p: Price | null) => (!p ? "-" : p.kind === "free" ? "free" : `${p.amount}${p.regular ? ` (was ${p.regular})` : ""}`);
  console.log("slug\tnsuid\tTHB\tstatus\tsalesStatus");
  for (const r of recs) console.log([r.slug, r.nsuid ?? "-", fmt(r.price), r.status + (r.note ? ` (${r.note})` : ""), r.salesStatus ?? "-"].join("\t"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
