// Server-only: reads the daily PlayStation Store TH price history (src/data/psstore-th/price-history.json, written by
// `npm run snapshot:psstore-prices`). Same format as the eShop history. Never import from a client component.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

type HistoryRow = [string, number, number, number]; // [date, regular, final, discountPercent]
type History = { checks: string[]; games: Record<string, HistoryRow[]> };

function load(): History | null {
  try {
    const file = join(process.cwd(), "src", "data", "psstore-th", "price-history.json");
    if (!existsSync(file)) return null;
    return JSON.parse(readFileSync(file, "utf8")) as History;
  } catch {
    return null;
  }
}
const HISTORY = load();

/** What Keykura has recorded for a PS Store TH price (key = productId of the main edition). */
export function psStorePriceStats(productId: string | null): { since: string | null; lowest: { price: number; date: string } | null } {
  if (!HISTORY || !productId) return { since: null, lowest: null };
  const rows = HISTORY.games[productId] ?? [];
  if (!rows.length) return { since: null, lowest: null };
  const since = HISTORY.checks[0] ?? rows[0][0];
  if (rows.length < 2) return { since, lowest: null };
  const low = rows.reduce((m, r) => (r[2] < m[2] ? r : m));
  return { since, lowest: { price: low[2], date: low[0] } };
}
