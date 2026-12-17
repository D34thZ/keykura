import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildChart, buildSeries, buildSpans, checkedDays, clipPoints, computeStats, hasEnoughData, niceTicks, parseRange,
  rangeAvailable, spanDays, tableRows, totalMissingDays, type History,
} from "../../src/lib/price-history.ts";

const day = (n: number) => new Date(Date.UTC(2026, 0, n)).toISOString().slice(0, 10); // n=1 -> 2026-01-01
const days = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => day(from + i));

const sample: History = {
  checks: ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-06", "2026-01-07"], // 04 and 05 never checked
  games: {
    a: [
      ["2026-01-01", 1000, 1000, 0],
      ["2026-01-03", 1000, 700, 30],
      ["2026-01-07", 1000, 1000, 0],
    ],
    free: [["2026-01-02", 0, 0, 0]],
    gone: [["2026-02-01", 100, 100, 0]],
  },
};

test("change-points become one price per real check day", () => {
  const s = buildSeries(sample, "a")!;
  assert.deepEqual(s.points.map((p) => [p.date, p.final]), [
    ["2026-01-01", 1000], ["2026-01-02", 1000], ["2026-01-03", 700], ["2026-01-06", 700], ["2026-01-07", 1000],
  ]);
  assert.equal(checkedDays(s), 5);
  assert.equal(spanDays(s), 6);
});

test("a game starts at its own first row, not at the first check of the file", () => {
  const s = buildSeries(sample, "free")!;
  assert.deepEqual(s.points.map((p) => p.date), ["2026-01-02", "2026-01-03", "2026-01-06", "2026-01-07"]);
});

test("unknown key, missing history or no check after the first row -> null", () => {
  assert.equal(buildSeries(sample, "nope"), null);
  assert.equal(buildSeries(sample, null), null);
  assert.equal(buildSeries(null, "a"), null);
  assert.equal(buildSeries(sample, "gone"), null);
});

test("days between checks that were skipped are a gap, never a known price", () => {
  const s = buildSeries(sample, "a")!;
  const spans = buildSpans(s.points);
  assert.deepEqual(spans.map((x) => x.gap), [false, false, true, false]);
  assert.equal(spans[2].missingDays, 2);
  assert.equal(totalMissingDays(s.points), 2);
  const g = buildChart(s.points);
  assert.ok(g.finalGap.startsWith("M") && g.finalGap.includes("L"), "gap is a dashed straight line");
  assert.equal((g.finalGap.match(/M/g) ?? []).length, 1);
  assert.equal((g.finalSolid.match(/M/g) ?? []).length, 3);
  assert.ok(g.finalSolid.includes("H") && g.finalSolid.includes("V"), "solid parts are steps");
});

test("table lists changes, edges of gaps and the gap itself", () => {
  const rows = tableRows(buildSeries(sample, "a")!.points);
  assert.deepEqual(rows.map((r) => (r.kind === "gap" ? `gap ${r.from}..${r.to}` : r.p.date)), [
    "2026-01-01", "2026-01-03", "gap 2026-01-04..2026-01-05", "2026-01-06", "2026-01-07",
  ]);
});

test("stats: lowest / highest with dates, number of drops, deepest discount, last drop", () => {
  const st = computeStats(buildSeries(sample, "a")!.rows)!;
  assert.deepEqual(st.lowest, { price: 700, date: "2026-01-03" });
  assert.deepEqual(st.highest, { price: 1000, date: "2026-01-01" });
  assert.equal(st.drops, 1);
  assert.deepEqual(st.maxDiscount, { pct: 30, date: "2026-01-03" });
  assert.deepEqual(st.lastDrop, { date: "2026-01-03", from: 1000, to: 700 });
});

test("stats: never discounted -> no drop facts; no rows -> null", () => {
  const st = computeStats([["2026-01-01", 500, 500, 0], ["2026-01-09", 600, 600, 0]])!;
  assert.equal(st.drops, 0);
  assert.equal(st.maxDiscount, null);
  assert.equal(st.lastDrop, null);
  assert.equal(computeStats([]), null);
});

test("chart appears only from 14 checked days", () => {
  const mk = (n: number): History => ({ checks: days(1, n), games: { g: [[day(1), 100, 100, 0]] } });
  assert.equal(hasEnoughData(buildSeries(mk(13), "g")), false);
  assert.equal(hasEnoughData(buildSeries(mk(14), "g")), true);
  assert.equal(hasEnoughData(null), false);
});

test("ranges: parsed from the URL, only offered when the history is long enough", () => {
  assert.equal(parseRange("3m"), "3m");
  assert.equal(parseRange(["1y", "3m"]), "1y");
  assert.equal(parseRange("bogus"), "all");
  assert.equal(parseRange(undefined), "all");
  const short = buildSeries({ checks: days(1, 30), games: { g: [[day(1), 100, 100, 0]] } }, "g")!;
  assert.equal(rangeAvailable(short, "all"), true);
  assert.equal(rangeAvailable(short, "3m"), false);
  assert.equal(clipPoints(short, "3m").length, 30, "unavailable range falls back to everything");
  const long: History = { checks: [], games: { g: [["2025-01-01", 100, 100, 0]] } };
  for (let d = 0; d <= 400; d++) long.checks.push(new Date(Date.UTC(2025, 0, 1 + d)).toISOString().slice(0, 10));
  const ls = buildSeries(long, "g")!;
  assert.equal(rangeAvailable(ls, "1y"), true);
  const last = ls.points.at(-1)!.date;
  const clipped = clipPoints(ls, "3m");
  assert.equal(clipped.at(-1)!.date, last);
  assert.equal(clipped.length, 91);
});

test("regular price line only when it differs from the selling price", () => {
  const flat = buildSeries({ checks: days(1, 3), games: { g: [[day(1), 100, 100, 0]] } }, "g")!;
  assert.equal(buildChart(flat.points).showRegular, false);
  const sale = buildSeries({ checks: days(1, 3), games: { g: [[day(1), 100, 100, 0], [day(2), 100, 50, 50]] } }, "g")!;
  const g = buildChart(sale.points);
  assert.equal(g.showRegular, true);
  assert.equal(g.drops.length, 1);
  assert.equal(g.drops[0].price, 50);
});

test("axis ticks cover the data and a flat price still gets an axis", () => {
  const t = niceTicks(189, 189);
  assert.ok(t.length >= 2 && t[0] < 189 && t.at(-1)! > 189);
  const t2 = niceTicks(567, 1890);
  assert.ok(t2[0] <= 567 && t2.at(-1)! >= 1890);
});
