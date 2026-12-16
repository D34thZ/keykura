// Server-only: reads the daily eShop TH price history (src/data/eshop-th/price-history.json, written by the
// price-snapshot workflow). The file is optional – until it is merged to main, pages simply show no history.
// Never import this from a client component (it uses node:fs).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

type HistoryRow = [string, number, number, number]; // [date, regular, final, discountPercent]
type History = { checks: string[]; games: Record<string, HistoryRow[]> };

function load(): History | null {
  try {
    const file = join(process.cwd(), "src", "data", "eshop-th", "price-history.json");
    if (!existsSync(file)) return null;
    return JSON.parse(readFileSync(file, "utf8")) as History;
  } catch {
    return null;
  }
}
const HISTORY = load();

/** What Keykura has recorded for a Thai eShop price (change-points only). Same shape as PC `priceStats`. */
export function eshopPriceStats(nsuid: string | null): { since: string | null; lowest: { price: number; date: string } | null } {
  if (!HISTORY || !nsuid) return { since: null, lowest: null };
  const rows = HISTORY.games[nsuid] ?? [];
  if (!rows.length) return { since: null, lowest: null };
  const since = HISTORY.checks[0] ?? rows[0][0];
  if (rows.length < 2) return { since, lowest: null };
  const low = rows.reduce((m, r) => (r[2] < m[2] ? r : m));
  return { since, lowest: { price: low[2], date: low[0] } };
}
