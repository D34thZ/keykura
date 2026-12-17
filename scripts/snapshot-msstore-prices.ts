// Daily Thai Microsoft Store price snapshot -> src/data/msstore-th/price-history.json (+ current price / Game Pass in xbox-games.json).
// Run: npm run snapshot:msstore-prices [-- --dry-run] [-- --seed] [-- --only slug,slug]
//   --dry-run  fetch and report, write nothing
//   --seed     no network: create price-history.json from the prices already in xbox-games.json (only when the file does not exist yet)
//   (fetching needs `npx playwright install chromium` once, or PW_CHROME=/path/to/chrome)
// Rules (AGENTS.md #1): the game list is NEVER changed (no game added or removed); only `price`, `gamePass` and `priceCheckedAt` are updated.
// Prices are read exactly like the importer does (scripts/lib/msstore-th.ts: __PRELOADED_STATE__ of the product page, "everyone" offer of the
// preferred SKU, THB only). A page that cannot be read, or shows no THB price, records NOTHING for that game that day and the old values stay.
// History is change-point based (same format as the other history files): a row is added only when (regular, final, discountPercent) changes.
import { chromium } from "@playwright/test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bangkokDate, sleep } from "./lib/eshop-th.ts";
import { gamePassNames, preloadedState, priceOf, type Price, type Summary } from "./lib/msstore-th.ts";

const UA = "Keykura-snapshot/1.0 (+https://github.com/D34thZ/keykura; Thai game-info site)";
const DELAY_MS = 1600; // >= 1.5 s between requests
const SOURCE = "https://www.microsoft.com/en-th/store/ (Thai Microsoft Store, THB)";

type Row = [date: string, regular: number, final: number, discountPercent: number];
type History = { source: string; checks: string[]; games: Record<string, Row[]> };
type Game = { slug: string; productId: string; title: string; price: Price | null; gamePass: string[]; sourceUrl: string; checkedAt: string; priceCheckedAt?: string } & Record<string, unknown>;

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data", "msstore-th");
const GAMES_FILE = join(DIR, "xbox-games.json");
const HISTORY_FILE = join(DIR, "price-history.json");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const seedOnly = args.includes("--seed");
const onlyArg = args.indexOf("--only");
const only = onlyArg >= 0 ? new Set((args[onlyArg + 1] ?? "").split(",").map((s) => s.trim()).filter(Boolean)) : null;

/** [regular, final, discountPercent] of a price as stored in the history (free = 0/0/0; no sale = regular equals final). */
function rowOf(p: Price): [number, number, number] {
  return p.kind === "free" ? [0, 0, 0] : [p.regular ?? p.amount, p.amount, p.regular !== null && p.regular > p.amount ? (p.discountPercent ?? 0) : 0];
}

/** From the prices already in the games file – no network. One row per priced game, dated by when that price was read. */
function seed(games: Game[]): History {
  const h: History = { source: SOURCE, checks: [], games: {} };
  for (const g of games) {
    if (!g.price) continue;
    const date = (g.priceCheckedAt ?? g.checkedAt).slice(0, 10);
    h.games[g.productId] = [[date, ...rowOf(g.price)]];
    if (!h.checks.includes(date)) h.checks.push(date);
  }
  h.checks.sort();
  return h;
}

async function main() {
  const games = JSON.parse(readFileSync(GAMES_FILE, "utf8")) as Game[];

  if (seedOnly) {
    if (existsSync(HISTORY_FILE)) throw new Error("price-history.json already exists – --seed only creates it");
    const h = seed(games);
    console.log(`seeded ${Object.keys(h.games).length} games (of ${games.length}; the rest have no price) on ${h.checks.join(", ")}${dryRun ? " (dry run, not written)" : ""}`);
    if (!dryRun) writeFileSync(HISTORY_FILE, JSON.stringify(h, null, 2) + "\n");
    return;
  }

  const today = bangkokDate();
  const seeded = !existsSync(HISTORY_FILE);
  const history: History = seeded ? seed(games) : JSON.parse(readFileSync(HISTORY_FILE, "utf8"));
  const todo = games.filter((g) => !only || only.has(g.slug));

  const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  let ok = 0, failed = 0, noPrice = 0, changed = 0, onSale = 0, passChanged = 0;
  let last = 0;
  try {
    const page = await (await browser.newContext({ userAgent: UA, locale: "en-TH" })).newPage();
    for (const [i, g] of todo.entries()) {
      const wait = last + DELAY_MS - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
      let summary: Summary | undefined;
      let pageText = "";
      try {
        const res = await page.goto(g.sourceUrl, { waitUntil: "domcontentloaded", timeout: 60_000 });
        if (!res || !res.ok()) throw new Error(`HTTP ${res?.status()}`);
        await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
        summary = preloadedState(await page.content())?.core2?.products?.productSummaries?.[g.productId];
        if (!summary) throw new Error("no __PRELOADED_STATE__ summary for this productId");
        pageText = await page.innerText("body").catch(() => "");
      } catch (err) {
        failed++;
        console.warn(`ERROR ${g.productId} ${g.title}: ${(err as Error).message}`);
        continue;
      }

      // Game Pass: refresh from the page; an id-only answer never overwrites plan names we already have.
      const gp = gamePassNames(pageText, summary.includedWithPassesProductIds).names;
      const idOnly = gp.length > 0 && gp.every((n) => n.startsWith("pass:"));
      const keepOld = idOnly && g.gamePass.some((n) => !n.startsWith("pass:"));
      if (!keepOld && JSON.stringify(gp) !== JSON.stringify(g.gamePass)) {
        passChanged++;
        g.gamePass = gp;
      }

      const { price } = priceOf(summary);
      if (!price) {
        noPrice++;
        console.warn(`NO THB PRICE ${g.productId} ${g.title} – nothing recorded, old value kept`);
        continue;
      }
      ok++;
      const row = rowOf(price);
      if (row[2] > 0 && row[1] > row[2]) onSale++;
      const rows = (history.games[g.productId] ??= []);
      const before = rows.at(-1);
      if (before && before[0] === today) rows.pop(); // re-run on the same day replaces that day's row
      const prev = rows.at(-1);
      if (!prev || prev[1] !== row[0] || prev[2] !== row[1] || prev[3] !== row[2]) rows.push([today, ...row]);
      const now = rows.at(-1)!;
      if (before && (before[1] !== now[1] || before[2] !== now[2] || before[3] !== now[3])) changed++;
      g.price = price;
      g.priceCheckedAt = today;
      if ((i + 1) % 10 === 0) console.log(`  ${i + 1}/${todo.length}`);
    }
  } finally {
    await browser.close();
  }

  if (ok > 0 && !history.checks.includes(today)) history.checks.push(today);
  history.checks.sort();

  console.log(`\nMicrosoft Store TH price snapshot ${today}${dryRun ? " (dry run – nothing written)" : ""}${seeded ? " [history seeded from xbox-games.json]" : ""}`);
  console.log(`- games in file: ${games.length} (never added/removed); read: ${todo.length}`);
  console.log(`- THB price read ok: ${ok} / page error: ${failed} / no THB price on page (old value kept): ${noPrice}`);
  console.log(`- price changed since the last row: ${changed}; on sale now: ${onSale}; Game Pass list changed: ${passChanged}`);

  if (dryRun) return;
  if (ok === 0) throw new Error("No game fetched successfully – nothing written.");
  writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2) + "\n");
  writeFileSync(GAMES_FILE, JSON.stringify(games, null, 2) + "\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
