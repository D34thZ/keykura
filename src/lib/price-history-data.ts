// Server-only: loads the four daily price-history files (written by the snapshot workflows – never edit them by hand).
// Never import this from a client component (it uses node:fs).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildSeries, type History, type Series } from "./price-history";

export type HistorySource = "steam" | "eshop" | "psstore" | "msstore";
const FILES: Record<HistorySource, string> = { steam: "steam-th", eshop: "eshop-th", psstore: "psstore-th", msstore: "msstore-th" };
const cache = new Map<HistorySource, History | null>();

function load(source: HistorySource): History | null {
  if (cache.has(source)) return cache.get(source)!;
  let h: History | null = null;
  try {
    const file = join(process.cwd(), "src", "data", FILES[source], "price-history.json");
    if (existsSync(file)) h = JSON.parse(readFileSync(file, "utf8")) as History;
  } catch {
    h = null;
  }
  cache.set(source, h);
  return h;
}

/** key = Steam appid, eShop nsuid, PS Store or Microsoft Store productId. null = nothing recorded for it. */
export function seriesFor(source: HistorySource, key: string | number | null | undefined): Series | null {
  return buildSeries(load(source), key == null ? null : String(key));
}
