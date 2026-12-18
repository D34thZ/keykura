// Shared merge for every importer that builds a "game list" (steam, msstore, playstation, nintendo).
// Owner rule (18 Dec 2026): a game that is already in our file is never deleted by an importer.
//   - still readable        -> update its fields normally
//   - gone from the source  -> keep every old field, listing.inSource = false, add a dated note
//   - new game              -> only added when it meets the owner's criteria
//   - slug of an old game never changes (URL)
//   - the ONLY way to delete: a slug in src/data/removed.json (owner's order) - importers skip those
// Keep this file dependency-free and erasable-syntax only (Node runs it directly).
import { existsSync, readFileSync } from "node:fs";

export type Listing = {
  inSource: boolean;
  lastSeenInSource: string | null; // "YYYY-MM-DD"
  meetsCriteria: boolean | null; // null = not evaluated / unknown
  note?: string; // e.g. "ไม่อยู่ในรายการของแหล่งข้อมูลแล้วตั้งแต่ 2026-12-18 (คงข้อมูลเดิมไว้)"
};
export type Removed = { slug: string; reason: string; approvedBy: string; date: string };

export type CatalogRecord = { slug: string; listing?: Listing };

/** What an importer found this run for one game. */
export type Incoming<T extends CatalogRecord> = {
  record: T; // fresh data (its slug is only used when the game is new)
  inSource: boolean; // is it in the store's list this run?
  meetsCriteria: boolean | null; // owner's criteria; null = could not evaluate
};

export type MergeSummary = {
  added: string[];
  updated: string[];
  notInSource: string[]; // old games kept although the source no longer lists them
  skippedRemoved: string[];
  rejectedNew: string[]; // new games that did not meet the criteria (not added)
};

export type MergeResult<T extends CatalogRecord> = { records: T[]; summary: MergeSummary };

export type MergeOptions<T extends CatalogRecord> = {
  old: T[];
  incoming: Incoming<T>[];
  keyOf: (r: T) => string; // stable identity (appid, productId, ...) - NOT the slug
  today: string; // "YYYY-MM-DD"
  removed?: ReadonlySet<string>;
  /** Merge fresh data over the old record. Default: `{ ...old, ...fresh }` with the old slug. */
  combine?: (old: T, fresh: T) => T;
};

/** Reads src/data/removed.json (or any path). Missing file = nothing removed. */
export function loadRemoved(path: string): Removed[] {
  if (!existsSync(path)) return [];
  const data: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (!Array.isArray(data)) throw new Error(`${path} must be a JSON array`);
  for (const r of data as Partial<Removed>[]) {
    if (!r || typeof r.slug !== "string" || !r.slug) throw new Error(`${path}: every entry needs a slug`);
    if (r.approvedBy !== "owner") throw new Error(`${path}: "${r.slug}" must have approvedBy: "owner"`);
  }
  return data as Removed[];
}
export const removedSlugs = (list: readonly Removed[]): Set<string> => new Set(list.map((r) => r.slug));

export function mergeCatalog<T extends CatalogRecord>(opts: MergeOptions<T>): MergeResult<T> {
  const { old, incoming, keyOf, today } = opts;
  const removed = opts.removed ?? new Set<string>();
  const combine = opts.combine ?? ((o: T, f: T): T => ({ ...o, ...f }));
  const summary: MergeSummary = { added: [], updated: [], notInSource: [], skippedRemoved: [], rejectedNew: [] };

  const oldByKey = new Map(old.map((r) => [keyOf(r), r]));
  const seen = new Map<string, Incoming<T>>(); // last one wins if a key shows up twice
  for (const inc of incoming) seen.set(keyOf(inc.record), inc);

  const skip = (slug: string) => {
    if (!summary.skippedRemoved.includes(slug)) summary.skippedRemoved.push(slug);
  };

  const records: T[] = [];
  // 1) every old game stays, in its old position
  for (const o of old) {
    if (removed.has(o.slug)) {
      skip(o.slug);
      continue;
    }
    const inc = seen.get(keyOf(o));
    const prevSeen = o.listing?.lastSeenInSource ?? null;
    if (inc) {
      const merged = combine(o, inc.record);
      records.push({
        ...merged,
        slug: o.slug, // never changes
        listing: {
          inSource: inc.inSource,
          lastSeenInSource: inc.inSource ? today : prevSeen,
          meetsCriteria: inc.meetsCriteria,
          ...(inc.inSource ? {} : { note: `ไม่อยู่ในรายการของแหล่งข้อมูลแล้ว (ตรวจเมื่อ ${today}, เห็นล่าสุด ${prevSeen ?? "ไม่ทราบ"}) ยังอัปเดตข้อมูลได้ จึงคงหน้าเกมไว้` }),
        },
      });
      summary.updated.push(o.slug);
      if (!inc.inSource) summary.notInSource.push(o.slug);
    } else {
      // could not be read at all: keep everything, never guess new values
      records.push({
        ...o,
        listing: {
          inSource: false,
          lastSeenInSource: prevSeen,
          meetsCriteria: o.listing?.meetsCriteria ?? null,
          note: o.listing?.inSource === false && o.listing.note ? o.listing.note : `ไม่อยู่ในรายการของแหล่งข้อมูลและดึงข้อมูลไม่ได้ ตรวจเมื่อ ${today} (คงข้อมูลเดิมไว้)`,
        },
      });
      summary.notInSource.push(o.slug);
    }
  }
  // 2) new games: only when they meet the criteria
  for (const [key, inc] of seen) {
    if (oldByKey.has(key)) continue;
    const slug = inc.record.slug;
    if (removed.has(slug)) {
      skip(slug);
      continue;
    }
    if (inc.meetsCriteria !== true || !inc.inSource) {
      summary.rejectedNew.push(slug);
      continue;
    }
    records.push({ ...inc.record, listing: { inSource: true, lastSeenInSource: today, meetsCriteria: true } });
    summary.added.push(slug);
  }
  return { records, summary };
}

/** The end-of-run lines every importer prints. */
export function formatSummary(label: string, s: MergeSummary): string {
  const names = (xs: string[]) => (xs.length ? `: ${xs.join(", ")}` : "");
  return [
    `[${label}] เพิ่มใหม่ ${s.added.length}, อัปเดต ${s.updated.length}, ไม่อยู่ในแหล่งแล้ว ${s.notInSource.length}${names(s.notInSource)}, ` +
      `ข้ามเพราะ removed ${s.skippedRemoved.length}${names(s.skippedRemoved)}` +
      (s.rejectedNew.length ? `, ใหม่แต่ไม่ผ่านเกณฑ์ ${s.rejectedNew.length}` : ""),
  ].join("\n");
}
