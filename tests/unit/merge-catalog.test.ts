import assert from "node:assert/strict";
import { test } from "node:test";
import { formatSummary, mergeCatalog, removedSlugs, type CatalogRecord, type Incoming } from "../../scripts/lib/merge-catalog.ts";

type G = CatalogRecord & { id: number; price: number };
const TODAY = "2026-12-18";
const k = (g: G) => String(g.id);
const inc = (record: G, inSource = true, meetsCriteria: boolean | null = true): Incoming<G> => ({ record, inSource, meetsCriteria });

test("old + new: old updated in place (slug kept), new appended with listing", () => {
  const old: G[] = [{ slug: "a", id: 1, price: 100 }];
  const { records, summary } = mergeCatalog({
    old,
    incoming: [inc({ slug: "a-renamed", id: 1, price: 90 }), inc({ slug: "b", id: 2, price: 50 })],
    keyOf: k,
    today: TODAY,
  });
  assert.deepEqual(records.map((r) => [r.slug, r.price]), [["a", 90], ["b", 50]]);
  assert.deepEqual(records[0].listing, { inSource: true, lastSeenInSource: TODAY, meetsCriteria: true });
  assert.deepEqual(records[1].listing, { inSource: true, lastSeenInSource: TODAY, meetsCriteria: true });
  assert.deepEqual(summary.added, ["b"]);
  assert.deepEqual(summary.updated, ["a"]);
});

test("old game missing from the source and unreadable: kept untouched, inSource false, dated note", () => {
  const old: G[] = [{ slug: "a", id: 1, price: 100, listing: { inSource: true, lastSeenInSource: "2026-12-01", meetsCriteria: true } }];
  const { records, summary } = mergeCatalog({ old, incoming: [], keyOf: k, today: TODAY });
  assert.equal(records.length, 1);
  assert.equal(records[0].price, 100);
  assert.equal(records[0].listing?.inSource, false);
  assert.equal(records[0].listing?.lastSeenInSource, "2026-12-01");
  assert.equal(records[0].listing?.meetsCriteria, true);
  assert.match(records[0].listing?.note ?? "", /2026-12-18/);
  assert.deepEqual(summary.notInSource, ["a"]);
});

test("old game out of the list but still readable: fields updated, inSource false, lastSeen kept", () => {
  const old: G[] = [{ slug: "a", id: 1, price: 100, listing: { inSource: true, lastSeenInSource: "2026-12-01", meetsCriteria: true } }];
  const { records, summary } = mergeCatalog({ old, incoming: [inc({ slug: "a", id: 1, price: 70 }, false, null)], keyOf: k, today: TODAY });
  assert.equal(records[0].price, 70);
  assert.deepEqual({ ...records[0].listing, note: undefined }, { inSource: false, lastSeenInSource: "2026-12-01", meetsCriteria: null, note: undefined });
  assert.deepEqual(summary.notInSource, ["a"]);
  assert.deepEqual(summary.updated, ["a"]);
});

test("old game that no longer meets the criteria stays", () => {
  const old: G[] = [{ slug: "a", id: 1, price: 100 }];
  const { records } = mergeCatalog({ old, incoming: [inc({ slug: "a", id: 1, price: 100 }, true, false)], keyOf: k, today: TODAY });
  assert.equal(records.length, 1);
  assert.equal(records[0].listing?.meetsCriteria, false);
  assert.equal(records[0].listing?.inSource, true);
});

test("new game that fails the criteria (or is unknown) is not added", () => {
  const { records, summary } = mergeCatalog({
    old: [],
    incoming: [inc({ slug: "x", id: 9, price: 1 }, true, false), inc({ slug: "y", id: 10, price: 1 }, true, null)],
    keyOf: k,
    today: TODAY,
  });
  assert.equal(records.length, 0);
  assert.deepEqual(summary.rejectedNew, ["x", "y"]);
});

test("removed.json: old removed game is dropped, new removed game is skipped", () => {
  const old: G[] = [{ slug: "a", id: 1, price: 100 }, { slug: "keep", id: 3, price: 5 }];
  const removed = removedSlugs([{ slug: "a", reason: "r", approvedBy: "owner", date: TODAY }, { slug: "n", reason: "r", approvedBy: "owner", date: TODAY }]);
  const { records, summary } = mergeCatalog({
    old,
    incoming: [inc({ slug: "a", id: 1, price: 1 }), inc({ slug: "n", id: 2, price: 1 })],
    keyOf: k,
    today: TODAY,
    removed,
  });
  assert.deepEqual(records.map((r) => r.slug), ["keep"]);
  assert.deepEqual(summary.skippedRemoved.sort(), ["a", "n"]);
  assert.deepEqual(summary.added, []);
});

test("slug of an old game never changes, even when the fresh record has another slug", () => {
  const old: G[] = [{ slug: "dota-2", id: 570, price: 0 }];
  const { records } = mergeCatalog({ old, incoming: [inc({ slug: "dota-2-pc", id: 570, price: 0 })], keyOf: k, today: TODAY });
  assert.equal(records[0].slug, "dota-2");
});

test("summary line lists names and counts", () => {
  const line = formatSummary("steam", { added: ["a"], updated: ["b", "c"], notInSource: ["d"], skippedRemoved: [], rejectedNew: [] });
  assert.match(line, /เพิ่มใหม่ 1, อัปเดต 2, ไม่อยู่ในแหล่งแล้ว 1: d, ข้ามเพราะ removed 0/);
});
