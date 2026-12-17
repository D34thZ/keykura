// Pure helpers for the price-history chart (no fs, no React, no path aliases – so `node --test` can import it).
// Data shape (same in steam-th / eshop-th / psstore-th `price-history.json`):
//   checks: every day a snapshot was REALLY taken;  games[key]: change-points [date, regular, final, discountPercent].
// A change-point row means "from this check on, the price is this" – only valid for days listed in `checks`.
// Days with no check are unknown: we never draw them as a known price (dashed line + a note instead).

export type HistoryRow = [date: string, regular: number, final: number, discountPercent: number];
export type History = { checks: string[]; games: Record<string, HistoryRow[]> };
export type PricePoint = { date: string; regular: number; final: number; pct: number };
export type Series = { rows: HistoryRow[]; points: PricePoint[] };
export type Span = { from: PricePoint; to: PricePoint; gap: boolean; missingDays: number };

/** The chart appears once a game has been checked on at least this many different days. */
export const MIN_CHECK_DAYS = 14;
/** Below this much recorded time we do not talk about sale seasons at all. */
export const SEASON_MIN_DAYS = 365;

export type Range = "3m" | "6m" | "1y" | "all";
export const RANGES: Range[] = ["3m", "6m", "1y", "all"];
export const RANGE_DAYS: Record<Exclude<Range, "all">, number> = { "3m": 90, "6m": 182, "1y": 365 };

/** Days since 1970-01-01 for "YYYY-MM-DD" (UTC, so no timezone surprises). */
export function dayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}
export function isoOfDay(n: number): string {
  return new Date(n * 86_400_000).toISOString().slice(0, 10);
}

/** Change-points -> one price point per real check day, starting at the game's first row. null = nothing recorded. */
export function buildSeries(history: History | null | undefined, key: string | null | undefined): Series | null {
  if (!history || !key) return null;
  const rows = [...(history.games[key] ?? [])].sort((a, b) => a[0].localeCompare(b[0]));
  if (!rows.length) return null;
  const checks = [...new Set(history.checks)].sort().filter((c) => c >= rows[0][0]);
  const points: PricePoint[] = [];
  let ri = 0;
  for (const date of checks) {
    while (ri + 1 < rows.length && rows[ri + 1][0] <= date) ri++;
    const [, regular, final, pct] = rows[ri];
    points.push({ date, regular, final, pct });
  }
  if (!points.length) return null;
  return { rows, points };
}

/** How many different days Keykura really checked this game. */
export function checkedDays(s: Series): number {
  return s.points.length;
}
/** Calendar days between the first and last check. */
export function spanDays(s: Series): number {
  return dayNumber(s.points[s.points.length - 1].date) - dayNumber(s.points[0].date);
}
export function hasEnoughData(s: Series | null): s is Series {
  return !!s && checkedDays(s) >= MIN_CHECK_DAYS;
}

/** Neighbouring checks; `gap` = more than one day apart, i.e. days in between were never checked. */
export function buildSpans(points: PricePoint[]): Span[] {
  const out: Span[] = [];
  for (let i = 1; i < points.length; i++) {
    const diff = dayNumber(points[i].date) - dayNumber(points[i - 1].date);
    out.push({ from: points[i - 1], to: points[i], gap: diff > 1, missingDays: Math.max(0, diff - 1) });
  }
  return out;
}
export function totalMissingDays(points: PricePoint[]): number {
  return buildSpans(points).reduce((n, s) => n + s.missingDays, 0);
}

export function parseRange(v: string | string[] | undefined): Range {
  const x = Array.isArray(v) ? v[0] : v;
  return x === "3m" || x === "6m" || x === "1y" ? x : "all";
}
/** A range is only offered when the recorded history is at least that long. */
export function rangeAvailable(s: Series, r: Range): boolean {
  return r === "all" || spanDays(s) >= RANGE_DAYS[r];
}
/** Checks inside the range (counted back from the latest check). An unavailable range falls back to "all". */
export function clipPoints(s: Series, r: Range): PricePoint[] {
  if (r === "all" || !rangeAvailable(s, r)) return s.points;
  const cutoff = dayNumber(s.points[s.points.length - 1].date) - RANGE_DAYS[r];
  return s.points.filter((p) => dayNumber(p.date) >= cutoff);
}

export type PriceStats = {
  lowest: { price: number; date: string };
  highest: { price: number; date: string };
  /** how many times the selling price went down (change-points where final < the previous final) */
  drops: number;
  /** deepest discount the store reported, with the first day it was seen */
  maxDiscount: { pct: number; date: string } | null;
  lastDrop: { date: string; from: number; to: number } | null;
};

/** Facts only – min/max/count of what was recorded. No forecast. */
export function computeStats(rows: HistoryRow[]): PriceStats | null {
  if (!rows.length) return null;
  let lowest = { price: rows[0][2], date: rows[0][0] };
  let highest = { price: rows[0][2], date: rows[0][0] };
  let maxDiscount: PriceStats["maxDiscount"] = null;
  let lastDrop: PriceStats["lastDrop"] = null;
  let drops = 0;
  rows.forEach(([date, , final, pct], i) => {
    if (final < lowest.price) lowest = { price: final, date };
    if (final > highest.price) highest = { price: final, date };
    if (pct > 0 && (!maxDiscount || pct > maxDiscount.pct)) maxDiscount = { pct, date };
    if (i > 0 && final < rows[i - 1][2]) {
      drops++;
      lastDrop = { date, from: rows[i - 1][2], to: final };
    }
  });
  return { lowest, highest, drops, maxDiscount, lastDrop };
}

/** "Nice" axis ticks covering [lo, hi]. */
export function niceTicks(lo: number, hi: number, count = 4): number[] {
  if (!(hi > lo)) {
    const pad = Math.max(1, Math.abs(lo) * 0.1);
    lo -= pad;
    hi += pad;
  }
  const raw = (hi - lo) / Math.max(1, count - 1);
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const out: number[] = [];
  for (let v = start; v <= end + step / 1000; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

export type ChartGeometry = {
  width: number;
  height: number;
  plot: { x0: number; x1: number; y0: number; y1: number };
  yTicks: { value: number; y: number }[];
  xTicks: { date: string; x: number }[];
  /** solid step line of the selling price (path data) */
  finalSolid: string;
  /** dashed lines across days that were never checked */
  finalGap: string;
  showRegular: boolean;
  regularSolid: string;
  regularGap: string;
  /** points where the selling price went down compared with the previous check */
  drops: { date: string; price: number; x: number; y: number }[];
};

const f = (n: number) => (Math.round(n * 10) / 10).toString();

/** All SVG coordinates for the chart, so the component only has to draw them. Needs ≥ 2 points. */
export function buildChart(points: PricePoint[], width = 400, height = 240): ChartGeometry {
  const plot = { x0: 52, x1: width - 14, y0: 14, y1: height - 34 };
  const d0 = dayNumber(points[0].date);
  const d1 = Math.max(dayNumber(points[points.length - 1].date), d0 + 1);
  const showRegular = points.some((p) => p.regular !== p.final);
  const values = points.flatMap((p) => (showRegular ? [p.final, p.regular] : [p.final]));
  const yTicksV = niceTicks(Math.min(...values), Math.max(...values));
  const yLo = yTicksV[0];
  const yHi = yTicksV[yTicksV.length - 1];
  const x = (date: string) => plot.x0 + ((dayNumber(date) - d0) / (d1 - d0)) * (plot.x1 - plot.x0);
  const y = (v: number) => plot.y1 - ((v - yLo) / (yHi - yLo || 1)) * (plot.y1 - plot.y0);

  const lines = (pick: (p: PricePoint) => number) => {
    let solid = "";
    let gap = "";
    for (const s of buildSpans(points)) {
      const [xa, ya, xb, yb] = [x(s.from.date), y(pick(s.from)), x(s.to.date), y(pick(s.to))];
      if (s.gap) gap += `M${f(xa)} ${f(ya)}L${f(xb)} ${f(yb)}`;
      else solid += `M${f(xa)} ${f(ya)}H${f(xb)}V${f(yb)}`; // step: the price changes on the day it was seen
    }
    return { solid, gap };
  };
  const fin = lines((p) => p.final);
  const reg = showRegular ? lines((p) => p.regular) : { solid: "", gap: "" };

  const mid = isoOfDay(Math.round((d0 + d1) / 2));
  const xTicks = [points[0].date, ...(d1 - d0 >= 4 ? [mid] : []), isoOfDay(d1)].map((date) => ({ date, x: x(date) }));

  return {
    width,
    height,
    plot,
    yTicks: yTicksV.map((value) => ({ value, y: y(value) })),
    xTicks,
    finalSolid: fin.solid,
    finalGap: fin.gap,
    showRegular,
    regularSolid: reg.solid,
    regularGap: reg.gap,
    drops: points.flatMap((p, i) => (i > 0 && p.final < points[i - 1].final ? [{ date: p.date, price: p.final, x: x(p.date), y: y(p.final) }] : [])),
  };
}

/** Rows worth a line in the "see all numbers" table: first/last check, every change, and each side of a gap. */
export function tableRows(points: PricePoint[]): ({ kind: "price"; p: PricePoint } | { kind: "gap"; from: string; to: string; days: number })[] {
  const out: ReturnType<typeof tableRows> = [];
  points.forEach((p, i) => {
    const prev = points[i - 1];
    if (prev) {
      const missing = dayNumber(p.date) - dayNumber(prev.date) - 1;
      if (missing > 0) out.push({ kind: "gap", from: isoOfDay(dayNumber(prev.date) + 1), to: isoOfDay(dayNumber(p.date) - 1), days: missing });
    }
    const changed = !prev || prev.final !== p.final || prev.regular !== p.regular;
    const afterGap = !!prev && dayNumber(p.date) - dayNumber(prev.date) > 1;
    if (changed || afterGap || i === points.length - 1) out.push({ kind: "price", p });
  });
  return out;
}
