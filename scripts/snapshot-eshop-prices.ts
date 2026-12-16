// Daily Thai eShop price snapshot -> src/data/eshop-th/price-history.json (+ current prices in games.json / upgrade-packs.json).
// Run: npm run snapshot:eshop-prices [-- --dry-run]    (no browser; reads nsuids already stored in the two data files)
// Rules (AGENTS.md #1): only THB prices from the price API are stored. Other currency, error or not_found = NOT recorded
// for that id that day and counted as an error. Never guess, never convert. Only price fields + priceCheckedAt are
// touched in the data files; entries are never added or removed.
// History is change-point based (like steam-th): a row [date, regular, final, discountPercent] is added only on change.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bangkokDate, fetchPrices, toPrice, type Price } from "./lib/eshop-th.ts";

type Row = [date: string, regular: number, final: number, discountPercent: number];
type History = { source: string; checks: string[]; games: Record<string, Row[]> };
type GameRec = { slug: string; nsuid: string | null; price: Price | null; checkedAt: string; priceCheckedAt?: string } & Record<string, unknown>;
type PackRec = {
  editionSlug: string;
  titleNsuid: string | null;
  upgradeNsuid: string | null;
  price: Price | null;
  gamePrice: ({ price: Price | null } & Record<string, unknown>) | null;
  checkedAt: string;
  priceCheckedAt?: string;
} & Record<string, unknown>;

const SOURCE = "https://api.ec.nintendo.com/v1/price?country=TH";
const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data", "eshop-th");
const GAMES_FILE = join(DIR, "games.json");
const PACKS_FILE = join(DIR, "upgrade-packs.json");
const HISTORY_FILE = join(DIR, "price-history.json");
const dryRun = process.argv.includes("--dry-run");

const toRow = (p: Price): [number, number, number] => (p.kind === "free" ? [0, 0, 0] : [p.regular ?? p.amount, p.amount, p.discountPercent ?? 0]);
const rowOf = (date: string, p: Price): Row => [date, ...toRow(p)];

async function main() {
  const games = JSON.parse(readFileSync(GAMES_FILE, "utf8")) as GameRec[];
  const packs = JSON.parse(readFileSync(PACKS_FILE, "utf8")) as PackRec[];
  const today = bangkokDate();
  const seeded = !existsSync(HISTORY_FILE);
  const history: History = seeded ? { source: SOURCE, checks: [], games: {} } : JSON.parse(readFileSync(HISTORY_FILE, "utf8"));

  // Seed from the prices already stored in the files (only ids that have no history yet).
  const seedPrice = (id: string | null, price: Price | null | undefined, checked: string) => {
    if (!id || !price || history.games[id]) return;
    const d = bangkokDate(checked);
    history.games[id] = [rowOf(d, price)];
    if (!history.checks.includes(d)) history.checks.push(d);
  };
  for (const g of games) seedPrice(g.nsuid, g.price, g.priceCheckedAt ?? g.checkedAt);
  for (const p of packs) {
    seedPrice(p.upgradeNsuid, p.price, p.priceCheckedAt ?? p.checkedAt);
    seedPrice(p.titleNsuid, p.gamePrice?.price, p.priceCheckedAt ?? p.checkedAt);
  }

  // Only entries that already carry a price are tracked (entries without one are the importers' business).
  const ids = [
    ...games.filter((g) => g.nsuid && g.price).map((g) => g.nsuid!),
    ...packs.filter((p) => p.upgradeNsuid && p.price).map((p) => p.upgradeNsuid!),
    ...packs.filter((p) => p.titleNsuid && p.gamePrice?.price).map((p) => p.titleNsuid!),
  ];
  const { prices, failed } = await fetchPrices(ids, true);

  const outcome = new Map<string, { price: Price } | { reason: string }>();
  for (const id of new Set(ids)) {
    if (failed.has(id)) { outcome.set(id, { reason: "request failed" }); continue; }
    const r = toPrice(prices.get(id));
    outcome.set(id, r.found && r.status === "ok" && r.price ? { price: r.price } : { reason: r.note ?? r.status });
  }

  let ok = 0, failedCount = 0, changed = 0, onSale = 0;
  for (const [id, o] of outcome) {
    if (!("price" in o)) {
      failedCount++;
      console.warn(`ERROR ${id}: ${o.reason}`);
      continue;
    }
    ok++;
    const row = toRow(o.price);
    if (row[2] > 0) onSale++;
    const rows = (history.games[id] ??= []);
    const before = rows.at(-1);
    if (before && before[0] === today) rows.pop(); // re-run on the same day replaces that day's row
    const last = rows.at(-1);
    if (!last || last[1] !== row[0] || last[2] !== row[1] || last[3] !== row[2]) rows.push([today, ...row]);
    const now = rows.at(-1)!;
    if (before && (before[1] !== now[1] || before[2] !== now[2] || before[3] !== now[3])) changed++;
  }

  const fresh = (id: string | null): Price | null => {
    const o = id ? outcome.get(id) : undefined;
    return o && "price" in o ? o.price : null;
  };
  for (const g of games) {
    const p = fresh(g.price ? g.nsuid : null);
    if (p) { g.price = p; g.priceCheckedAt = today; }
  }
  for (const r of packs) {
    let touched = false;
    const up = fresh(r.price ? r.upgradeNsuid : null);
    if (up) { r.price = up; touched = true; }
    const gp = fresh(r.gamePrice?.price ? r.titleNsuid : null);
    if (gp && r.gamePrice) { r.gamePrice.price = gp; touched = true; }
    if (touched) r.priceCheckedAt = today;
  }

  if (ok > 0 && !history.checks.includes(today)) history.checks.push(today);
  history.checks.sort();

  console.log(`\neShop TH price snapshot ${today}${dryRun ? " (dry run)" : ""}${seeded ? " [history seeded from data files]" : ""}`);
  console.log(`- fetched ok: ${ok} / failed: ${failedCount} (of ${outcome.size} unique ids)`);
  console.log(`- price changed: ${changed} ids; on sale now: ${onSale} ids`);

  if (dryRun) return;
  if (ok === 0) throw new Error("No id fetched successfully – nothing written.");
  writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2) + "\n");
  writeFileSync(GAMES_FILE, JSON.stringify(games, null, 2) + "\n");
  writeFileSync(PACKS_FILE, JSON.stringify(packs, null, 2) + "\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
