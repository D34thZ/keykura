// Daily Thai Steam price snapshot -> src/data/steam-th/price-history.json (+ current price in pc-games.json).
// Run: npm run snapshot:steam-prices [-- --dry-run]
// Rules (AGENTS.md #1): only prices Steam states in THB are stored. Anything else (other currency, error,
// missing data) is NOT recorded for that game that day and counts as an error. Never guess, never convert.
// History is change-point based: a row is added only when (initial, final, discountPercent) changes.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BATCH_SIZE = 25;
const DELAY_MS = 1600; // >= 1.5 s between requests
const RETRY_WAIT_MS = 60_000; // after HTTP 429
const MAX_RETRIES = 3;
const UA = "Keykura-snapshot/1.0 (+https://github.com/D34thZ/keykura; Thai game-info site)";
const SOURCE = "https://store.steampowered.com/ (cc=th)";

type Row = [date: string, initial: number, final: number, discountPercent: number];
type History = { source: string; checks: string[]; games: Record<string, Row[]> };
type Price =
  | { free: true }
  | { free: false; currency: "THB"; initial: number; final: number; discountPercent: number };
type Game = { appid: number; title: string; price: Price | null; checkedAt: string; priceCheckedAt?: string } & Record<string, unknown>;
type Outcome = { ok: true; row: [number, number, number]; price: Price } | { ok: false; reason: string };

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data", "steam-th");
const GAMES_FILE = join(DIR, "pc-games.json");
const HISTORY_FILE = join(DIR, "price-history.json");
const dryRun = process.argv.includes("--dry-run");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** YYYY-MM-DD in Asia/Bangkok. */
function bangkokDate(d: Date | string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
}

function seed(games: Game[]): History {
  const h: History = { source: SOURCE, checks: [], games: {} };
  for (const g of games) {
    if (!g.price) continue;
    const date = bangkokDate(g.checkedAt);
    h.games[String(g.appid)] = [g.price.free ? [date, 0, 0, 0] : [date, g.price.initial, g.price.final, g.price.discountPercent]];
    if (!h.checks.includes(date)) h.checks.push(date);
  }
  h.checks.sort();
  return h;
}

/** GET with 429 handling. Returns parsed JSON or throws. */
async function getJson(url: string): Promise<Record<string, unknown>> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
    if (res.status === 429) {
      if (attempt >= MAX_RETRIES) throw new Error("HTTP 429 (gave up)");
      console.warn(`429 – waiting ${RETRY_WAIT_MS / 1000}s (retry ${attempt + 1}/${MAX_RETRIES})`);
      await sleep(RETRY_WAIT_MS);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  }
}

function interpret(entry: unknown, prev: Price | null): Outcome {
  const e = entry as { success?: boolean; data?: unknown } | undefined;
  if (!e || e.success !== true) return { ok: false, reason: "success:false / no data" };
  const po = (e.data as { price_overview?: { currency?: string; initial?: number; final?: number; discount_percent?: number } } | undefined)?.price_overview;
  if (po) {
    if (po.currency !== "THB") return { ok: false, reason: `currency ${po.currency ?? "?"}` };
    if (![po.initial, po.final, po.discount_percent].every((n) => typeof n === "number")) return { ok: false, reason: "malformed price_overview" };
    const initial = po.initial! / 100, final = po.final! / 100, discountPercent = po.discount_percent!;
    return { ok: true, row: [initial, final, discountPercent], price: { free: false, currency: "THB", initial, final, discountPercent } };
  }
  if (prev?.free === true) return { ok: true, row: [0, 0, 0], price: { free: true } };
  return { ok: false, reason: "no price_overview and not previously free" };
}

async function main() {
  const games = JSON.parse(readFileSync(GAMES_FILE, "utf8")) as Game[];
  const today = bangkokDate(new Date());
  const history: History = existsSync(HISTORY_FILE) ? JSON.parse(readFileSync(HISTORY_FILE, "utf8")) : seed(games);
  const seeded = !existsSync(HISTORY_FILE);

  const raw = new Map<number, unknown>();
  let usedFallback = 0;
  const ids = games.map((g) => g.appid);
  let requests = 0;
  const pause = async () => { if (requests++ > 0) await sleep(DELAY_MS); };

  for (let i = 0; i < ids.length; i += BATCH_SIZE) {
    const batch = ids.slice(i, i + BATCH_SIZE);
    let body: Record<string, unknown> | null = null;
    await pause();
    try {
      body = await getJson(`https://store.steampowered.com/api/appdetails?appids=${batch.join(",")}&cc=th&filters=price_overview`);
    } catch (err) {
      console.warn(`batch ${i / BATCH_SIZE + 1} failed (${(err as Error).message})`);
    }
    for (const id of batch) if (body && String(id) in body) raw.set(id, body[String(id)]);
    // Fallback: one appid at a time for anything the batch did not return.
    for (const id of batch.filter((id) => !raw.has(id))) {
      usedFallback++;
      await pause();
      try {
        const one = await getJson(`https://store.steampowered.com/api/appdetails?appids=${id}&cc=th&filters=price_overview`);
        if (String(id) in one) raw.set(id, one[String(id)]);
      } catch (err) {
        console.warn(`appid ${id} failed (${(err as Error).message})`);
      }
    }
  }

  let ok = 0, failed = 0, changed = 0, onSale = 0;
  for (const g of games) {
    const key = String(g.appid);
    const out = raw.has(g.appid) ? interpret(raw.get(g.appid), g.price) : ({ ok: false, reason: "no response" } as Outcome);
    if (!out.ok) {
      failed++;
      console.warn(`ERROR ${g.appid} ${g.title}: ${out.reason}`);
      continue;
    }
    ok++;
    if (out.row[2] > 0) onSale++;
    const rows = (history.games[key] ??= []);
    const before = rows.at(-1);
    // Re-run on the same day: replace that day's row instead of stacking.
    if (before && before[0] === today) rows.pop();
    const last = rows.at(-1);
    if (!last || last[1] !== out.row[0] || last[2] !== out.row[1] || last[3] !== out.row[2]) rows.push([today, ...out.row]);
    const now = rows.at(-1)!;
    if (before && (before[1] !== now[1] || before[2] !== now[2] || before[3] !== now[3])) changed++;
    g.price = out.price;
    g.priceCheckedAt = today;
  }

  if (ok > 0 && !history.checks.includes(today)) history.checks.push(today);
  history.checks.sort();

  console.log(`\nSteam TH price snapshot ${today}${dryRun ? " (dry run)" : ""}${seeded ? " [history seeded from pc-games.json]" : ""}`);
  console.log(`- fetched ok: ${ok} / failed: ${failed} (of ${games.length}); single-appid fallback requests: ${usedFallback}`);
  console.log(`- price changed: ${changed} games; on sale now: ${onSale} games`);

  if (dryRun) return;
  if (ok === 0) throw new Error("No game fetched successfully – nothing written.");
  writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2) + "\n");
  writeFileSync(GAMES_FILE, JSON.stringify(games, null, 2) + "\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
