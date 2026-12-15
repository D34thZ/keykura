// Matches the Nintendo Everything list of Switch 2 upgrade-pack prices to our 106 Switch 2 Editions.
// Run: npm run import:upgrade-prices
// Editions with no confident match get NO record (the site shows "ยังไม่ยืนยัน"). Never guess.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type Upgrade = { kind: "free" } | { kind: "paid"; amount: number; currency: "USD" };
type PriceRecord = {
  editionSlug: string;
  upgrade: Upgrade;
  freeWith?: string;
  sourceTitle: string;
  sourceUrl: string;
  checkedAt: string;
};
type Edition = { slug: string; title: string };

const SOURCE_URL = "https://nintendoeverything.com/list-of-all-prices-for-nintendo-switch-2-upgrade-packs/";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const EDITIONS_FILE = join(ROOT, "src", "data", "nintendo-th", "switch2-editions.json");
const OUT_FILE = join(ROOT, "src", "data", "upgrade-prices.json");

// The article says these two packs are free with Nintendo Switch Online + Expansion Pack.
const NSO_EP = "Nintendo Switch Online + Expansion Pack";
const FREE_WITH: Record<string, string> = {
  "the legend of zelda breath of the wild": NSO_EP,
  "the legend of zelda tears of the kingdom": NSO_EP,
};

function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&nbsp;/g, " ");
}

/**
 * Same game, different name on the two sources (checked by Friday against both pages, 2026-12-15).
 * Key = normalized Nintendo TH title, value = normalized Nintendo Everything title.
 */
const ALIASES: Record<string, string> = {
  "romancing saga 2 revenge of the seven": "romancing saga 2",
  "braid anniversary": "braid anniversary edition",
  "planet of lana ii": "planet of lana 2",
  "hades ii": "hades 2",
  "unrailed 2 back on track": "unrailed 2",
  "sora no kiseki the 1st": "trails in the sky 1st chapter", // Japanese title of Trails in the Sky 1st Chapter
  "alphadia iii": "alphadia 3",
};

/** Drop edition suffixes, "+ subtitle", ™®, accents, case and punctuation. */
export function normalizeTitle(title: string): string {
  return title
    .replace(/[™®©]/g, "")
    .replace(/\s[–—-]\s*Nintendo Switch 2 Edition.*$/i, "")
    .replace(/\s+Nintendo Switch 2 Edition.*$/i, "")
    .replace(/\s\+\s.*$/, "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function parseList(html: string): { title: string; status: string }[] {
  return [...html.matchAll(/<li>([^<]*)<\/li>/g)].map((m) => {
    const text = decodeEntities(m[1]).replace(/\s+/g, " ").trim();
    const i = text.lastIndexOf(" – ");
    return i < 0 ? { title: text, status: "" } : { title: text.slice(0, i).trim(), status: text.slice(i + 3).trim() };
  });
}

function parseUpgrade(status: string): Upgrade | null {
  if (/^free$/i.test(status)) return { kind: "free" };
  const m = status.match(/^\$(\d+(?:\.\d{1,2})?)$/);
  return m ? { kind: "paid", amount: Number(m[1]), currency: "USD" } : null;
}

async function main() {
  const res = await fetch(SOURCE_URL, { headers: { "user-agent": "Mozilla/5.0 (compatible; keykura-import)" } });
  if (!res.ok) throw new Error(`${SOURCE_URL} -> HTTP ${res.status}`);
  const lines = parseList(await res.text());
  if (lines.length < 50) throw new Error(`Only ${lines.length} list items found; page layout changed?`);

  const checkedAt = new Date().toISOString().slice(0, 10);
  const editions = JSON.parse(readFileSync(EDITIONS_FILE, "utf8")) as Edition[];

  const bySource = new Map<string, { title: string; upgrade: Upgrade }[]>();
  const unparsed: string[] = [];
  for (const l of lines) {
    const upgrade = parseUpgrade(l.status);
    if (!upgrade) { unparsed.push(`${l.title} – ${l.status || "(no price)"}`); continue; }
    const key = normalizeTitle(l.title);
    bySource.set(key, [...(bySource.get(key) ?? []), { title: l.title, upgrade }]);
  }

  const records: PriceRecord[] = [];
  const unmatched: string[] = [];
  const ambiguous: string[] = [];
  for (const e of editions) {
    const own = normalizeTitle(e.title);
    const key = ALIASES[own] ?? own;
    const hits = bySource.get(key) ?? [];
    if (hits.length === 0) { unmatched.push(e.title); continue; }
    if (hits.length > 1) { ambiguous.push(e.title); continue; } // never guess between duplicates
    const rec: PriceRecord = { editionSlug: e.slug, upgrade: hits[0].upgrade, sourceTitle: hits[0].title, sourceUrl: SOURCE_URL, checkedAt };
    if (FREE_WITH[key]) rec.freeWith = FREE_WITH[key];
    records.push(rec);
  }

  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(records, null, 2) + "\n");
  console.log(`source list: ${lines.length} lines (${unparsed.length} without a parseable price)`);
  console.log(`matched ${records.length} / ${editions.length} editions, unmatched ${unmatched.length + ambiguous.length}`);
  if (unmatched.length) console.log("Unmatched editions:\n  " + unmatched.join("\n  "));
  if (ambiguous.length) console.log("Ambiguous (duplicate source lines), skipped:\n  " + ambiguous.join("\n  "));
  if (unparsed.length) console.log("Source lines skipped (no clear price):\n  " + unparsed.join("\n  "));
}

main().catch((e) => { console.error(e); process.exit(1); });
