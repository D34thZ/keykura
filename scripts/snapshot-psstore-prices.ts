// Daily PlayStation Store Thailand price snapshot -> src/data/psstore-th/price-history.json (+ current prices in games.json).
// Run: npm run snapshot:psstore-prices [-- --dry-run] [-- --seed-only]   (needs `npx playwright install chromium` once)
//   --dry-run   fetch and report, write nothing
//   --seed-only no network: create price-history.json from the prices already stored in games.json
// Rules (AGENTS.md #1): only THB prices read from the store's own GraphQL data are stored. Error, missing or non-THB
// price = NOT recorded for that edition (the old value stays) and counted as an error. Never guess, never convert.
// Only `price` / `psPlus` of editions that were fetched successfully + `priceCheckedAt` are touched in games.json;
// games and editions are never added or removed. Same method (and shared code) as import-psstore-th.
// History is change-point based (like steam-th / eshop-th), key = productId of the main edition (editions[0]):
// a row [date, regular, final, discountPercent] is added only on change.
import { chromium } from "@playwright/test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bangkokDate, UA } from "./lib/eshop-th.ts";
import { fetchProducts, STORE, toEditions, type Edition, type Status } from "./lib/psstore-th.ts";

type Row = [date: string, regular: number, final: number, discountPercent: number];
type History = { source: string; checks: string[]; games: Record<string, Row[]> };
type GameRec = {
  slug: string;
  conceptId: string | null;
  editions: Edition[];
  status: Status;
  checkedAt: string;
  priceCheckedAt?: string;
} & Record<string, unknown>;

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data", "psstore-th");
const GAMES_FILE = join(DIR, "games.json");
const HISTORY_FILE = join(DIR, "price-history.json");
const SOURCE = `${STORE}/concept/<conceptId> (GraphQL conceptRetrieveForUpsellWithCtas)`;
const dryRun = process.argv.includes("--dry-run");
const seedOnly = process.argv.includes("--seed-only");

type Price = NonNullable<Edition["price"]>;
const toRow = (p: Price): [number, number, number] => (p.kind === "free" ? [0, 0, 0] : [p.regular ?? p.amount, p.amount, p.discountPercent ?? 0]);

function loadHistory(): { history: History; seeded: boolean } {
  if (existsSync(HISTORY_FILE)) return { history: JSON.parse(readFileSync(HISTORY_FILE, "utf8")) as History, seeded: false };
  return { history: { source: SOURCE, checks: [], games: {} }, seeded: true };
}

/** The tracked edition of a game (the one the site shows as the main price), if it carries a price. */
const mainOf = (g: GameRec) => (g.status === "ok" && g.editions[0]?.price ? g.editions[0] : null);

function seed(history: History, games: GameRec[]) {
  for (const g of games) {
    const m = mainOf(g);
    if (!m || history.games[m.productId]) continue;
    const d = bangkokDate(`${g.priceCheckedAt ?? g.checkedAt}T12:00:00+07:00`);
    history.games[m.productId] = [[d, ...toRow(m.price!)]];
    if (!history.checks.includes(d)) history.checks.push(d);
  }
}

async function main() {
  const games = JSON.parse(readFileSync(GAMES_FILE, "utf8")) as GameRec[];
  const today = bangkokDate();
  const { history, seeded } = loadHistory();
  seed(history, games); // only ids without history yet
  if (seedOnly) {
    history.checks.sort();
    writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2) + "\n");
    console.log(`Seeded ${Object.keys(history.games).length} games from ${GAMES_FILE} (no network)`);
    return;
  }

  const targets = games.filter((g) => g.status === "ok" && g.conceptId && g.editions.length);
  const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  let okGames = 0, failedGames = 0, editionsUpdated = 0, editionsSkipped = 0, changed = 0, onSale = 0;
  try {
    const page = await (await browser.newContext({ userAgent: UA, locale: "en-TH" })).newPage();
    for (const [i, g] of targets.entries()) {
      try {
        const products = await fetchProducts(page, g.conceptId!); // throttled >= 1.5 s inside
        if (!products) throw new Error("store returned no products");
        const { editions: fresh } = toEditions(products);
        const byId = new Map(fresh.map((e) => [e.productId, e]));
        let touched = 0;
        for (const e of g.editions) {
          const f = byId.get(e.productId);
          if (!e.price && !f?.price) continue; // had no price and still has none (e.g. a demo): nothing to refresh
          if (!f || !f.price) {
            editionsSkipped++;
            console.warn(`  skip ${g.slug} / ${e.productId}: ${f ? "no THB price" : "edition not returned"} (kept old value)`);
            continue;
          }
          e.price = f.price;
          e.psPlus = f.psPlus;
          touched++;
        }
        editionsUpdated += touched;
        const main = g.editions[0];
        const freshMain = byId.get(main.productId);
        if (!touched) throw new Error("no edition could be refreshed");
        g.priceCheckedAt = today;
        if (freshMain?.price) {
          const row = toRow(freshMain.price);
          if (row[2] > 0) onSale++;
          const rows = (history.games[main.productId] ??= []);
          const before = rows.at(-1);
          if (before && before[0] === today) rows.pop(); // re-run on the same day replaces that day's row
          const last = rows.at(-1);
          if (!last || last[1] !== row[0] || last[2] !== row[1] || last[3] !== row[2]) rows.push([today, ...row]);
          const now = rows.at(-1)!;
          if (before && (before[1] !== now[1] || before[2] !== now[2] || before[3] !== now[3])) changed++;
        }
        okGames++;
      } catch (e) {
        failedGames++;
        console.warn(`ERROR ${g.slug}: ${(e as Error).message}`);
      }
      if ((i + 1) % 10 === 0) console.log(`  ${i + 1}/${targets.length}`);
    }
  } finally {
    await browser.close();
  }

  if (okGames > 0 && !history.checks.includes(today)) history.checks.push(today);
  history.checks.sort();

  console.log(`\nPS Store TH price snapshot ${today}${dryRun ? " (dry run)" : ""}${seeded ? " [history seeded from data file]" : ""}`);
  console.log(`- games ok: ${okGames} / failed: ${failedGames} (of ${targets.length})`);
  console.log(`- editions updated: ${editionsUpdated}, skipped: ${editionsSkipped}`);
  console.log(`- main price changed: ${changed}; main edition on sale now: ${onSale}`);

  if (dryRun) return;
  if (okGames === 0) throw new Error("No game fetched successfully – nothing written.");
  writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2) + "\n");
  writeFileSync(GAMES_FILE, JSON.stringify(games, null, 2) + "\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
