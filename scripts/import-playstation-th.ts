// Copies PS5 game facts from the official PlayStation Thailand pages into JSON.
// Run: npm run import:playstation-th [-- --limit N]   (needs `npx playwright install chromium` once)
// Only what the page states is stored; missing = null. No disc/digital format and no prices
// (the pages do not state them per game). --limit N fetches only the first N games (for tests; only those are merged).
// --out PATH writes there instead of src/data. Games already in the file are never deleted (docs/data-policy.md).
import { chromium, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { formatSummary, loadRemoved, mergeCatalog, removedSlugs, type Incoming, type Listing } from "./lib/merge-catalog.ts";

type GameRecord = {
  slug: string;
  title: string;
  productName: string;
  thaiVersion: boolean;
  platforms: ("PS5" | "PS4")[];
  publisher: string | null;
  releaseDate: string | null;
  thai: { text: boolean | null; voice: boolean | null };
  languagesRaw: string | null;
  sourceUrl: string;
  checkedAt: string;
  listing?: Listing;
};
type RawPage = {
  title: string;
  hasInfo: boolean;
  platform: string | null;
  release: string | null;
  publisher: string | null;
  voice: string | null;
  subtitles: string | null;
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIST_URL = "https://www.playstation.com/th-th/ps5/games/";
const ORIGIN = "https://www.playstation.com";
const OUT_FILE = join(ROOT, "src", "data", "playstation-th", "ps5-games.json");
const REMOVED_FILE = join(ROOT, "src", "data", "removed.json");
const DELAY_MS = 1100; // >= 1 second between requests
const UA = "Keykura-importer/1.0 (+https://github.com/D34thZ/keykura; Thai game-info site)";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Same slug function as import-nintendo-th.ts.
// PlayStation TH product names carry edition notes, e.g. "Aces of Thunder (English)",
// "UNTIL DAWN 2 (ฉบับภาษาอังกฤษ จีน ญี่ปุ่น เกาหลี และไทย)" or "(Chinese/Korean Ver.)".
// They are kept in `productName`; `title` drops only trailing language-version notes.
const LANG_WORDS = /^(?:english|thai|japanese|korean|chinese|simplified|traditional|french|german|italian|spanish|portuguese|russian|polish|arabic|dutch|turkish|indonesian|vietnamese|malay|brazil|brazilian|mexico|latin|american|france|and|ver\.?|version|tc|sc|kr|jp|en)$/i;
function isLangNote(note: string): boolean {
  if (/^ฉบับภาษา/.test(note.trim())) return true;
  const words = note.split(/[\s,/&]+/).filter(Boolean);
  return words.length > 0 && words.every((w) => LANG_WORDS.test(w));
}
function cleanTitle(raw: string): string {
  let t = raw.replace(/\s*PlayStation®?\s*Pre-Order Supply Pack\b/i, "");
  for (;;) {
    const m = t.match(/^(.*\S)\s*\(([^()]*)\)\s*$/);
    if (!m || !isLangNote(m[2])) return t.trim();
    t = m[1];
  }
}
// "(ฉบับภาษา... ไทย ...)" in Sony's own product name = a Thai-language version is sold.
function saysThaiVersion(raw: string): boolean {
  return /\(ฉบับภาษา[^()]*ไทย[^()]*\)/.test(raw) || /\([^()]*\bThai\b[^()]*\)/i.test(raw);
}

function slugify(title: string): string {
  const s = title
    .replace(/[™®©]/g, "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || "game-" + createHash("sha1").update(title).digest("hex").slice(0, 8);
}

function nintendoSlugs(): Set<string> {
  const dir = join(ROOT, "src", "data", "nintendo-th");
  const out = new Set<string>();
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    for (const r of JSON.parse(readFileSync(join(dir, f), "utf8")) as { slug: string }[]) out.add(r.slug);
  }
  return out;
}

// "29/4/2021" -> "2021-04-29". Anything else -> null (never guess).
function parseDate(text: string | null): string | null {
  const m = text?.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  let year = Number(m[3]);
  if (year > 2400) year -= 543;
  const [d, mo] = [Number(m[1]), Number(m[2])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${year}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function parsePlatforms(text: string | null): ("PS5" | "PS4")[] {
  const out: ("PS5" | "PS4")[] = [];
  if (text && /\bPS5\b/.test(text)) out.push("PS5");
  if (text && /\bPS4\b/.test(text)) out.push("PS4");
  return out;
}

const hasThai = (s: string) => /\bthai\b|ไทย/i.test(s);

async function collectLinks(page: Page, limit: number): Promise<string[]> {
  await page.goto(LIST_URL, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForSelector('a[href*="/th-th/games/"]', { state: "attached", timeout: 30_000 });
  // Press every "โหลดเพิ่ม" button until none is left, or no new link appears (or enough for --limit).
  const countLinks = () => page.locator('a[href*="/th-th/games/"]').count();
  let last = await countLinks();
  for (let stale = 0, round = 0; stale < 3 && round < 200 && last < limit * 4; round++) {
    const buttons = page.locator('button:has-text("โหลดเพิ่ม"):visible');
    const n = await buttons.count();
    if (n === 0) break;
    for (let i = 0; i < n; i++) {
      await buttons.nth(i).click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(500);
    }
    const now = await countLinks();
    stale = now > last ? 0 : stale + 1;
    last = now;
  }
  const hrefs = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLAnchorElement>('a[href*="/th-th/games/"]')]
      .filter((a) => !a.closest("header, nav, footer, [class*='shared-nav']"))
      .map((a) => a.getAttribute("href") ?? ""),
  );
  const slugs = new Set<string>();
  for (const h of hrefs) {
    const m = h.match(/\/th-th\/games\/([^/?#]+)\/?(?:[?#].*)?$/);
    if (m) slugs.add(m[1]);
  }
  return [...slugs].sort();
}

async function scrapeGame(page: Page, url: string): Promise<RawPage> {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
  // Game pages render the info table client-side; non-game pages never get it (-> skipped).
  await page
    .waitForSelector('[data-qa="gameInfo#releaseInformation#platform-value"]', { state: "attached", timeout: 15_000 })
    .catch(() => {});
  return page.evaluate(() => {
    const val = (k: string) => {
      const e = document.querySelector(`[data-qa="gameInfo#releaseInformation#${k}-value"]`);
      const t = (e?.textContent ?? "").replace(/\s+/g, " ").trim();
      return t || null;
    };
    return {
      title: (document.querySelector('[data-qa="mfe-game-title#name"], h1.game-title')?.textContent ?? "").replace(/\s+/g, " ").trim(),
      hasInfo: !!document.querySelector('[data-qa="gameInfo#releaseInformation#platform-value"]'),
      platform: val("platform"),
      release: val("releaseDate"),
      publisher: val("publisher"),
      voice: val("voice"),
      subtitles: val("subtitles"),
    };
  });
}

function toRecord(raw: RawPage, url: string, checkedAt: string): Omit<GameRecord, "slug"> | null {
  if (!raw.title || !raw.hasInfo) return null; // article / guide, not a game
  const platforms = parsePlatforms(raw.platform);
  if (!platforms.includes("PS5")) return null; // PS VR2-only or other
  const parts: string[] = [];
  if (raw.voice) parts.push(`Voice: ${raw.voice}`);
  if (raw.subtitles) parts.push(`Screen Languages: ${raw.subtitles}`);
  const languagesRaw = parts.length ? parts.join(" | ") : null;
  // No language list at all -> null. Only a voice list -> text unknown.
  const text = raw.subtitles ? hasThai(raw.subtitles) : null;
  const voice = raw.voice ? hasThai(raw.voice) : null;
  return {
    title: cleanTitle(raw.title),
    productName: raw.title,
    thaiVersion: saysThaiVersion(raw.title),
    platforms,
    publisher: raw.publisher,
    releaseDate: parseDate(raw.release),
    thai: { text, voice },
    languagesRaw,
    sourceUrl: url,
    checkedAt,
  };
}

async function main() {
  const li = process.argv.indexOf("--limit");
  const limit = li >= 0 ? Number(process.argv[li + 1]) : Infinity;
  if (!(limit > 0)) throw new Error("--limit needs a positive number");
  const checkedAt = new Date().toISOString().slice(0, 10);

  const oi = process.argv.indexOf("--out");
  const outFile = oi >= 0 ? process.argv[oi + 1] : OUT_FILE;
  if (!outFile) throw new Error("--out needs a path");
  const old: GameRecord[] = existsSync(OUT_FILE) ? (JSON.parse(readFileSync(OUT_FILE, "utf8")) as GameRecord[]) : [];
  const oldByUrl = new Map(old.map((r) => [r.sourceUrl, r]));
  const removed = removedSlugs(loadRemoved(REMOVED_FILE));

  const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  const records: { rec: Omit<GameRecord, "slug">; inSource: boolean }[] = [];
  let skipped = 0;
  let processed = 0;
  try {
    const ctx = await browser.newContext({ userAgent: UA, locale: "th-TH" });
    const page = await ctx.newPage();
    const links = await collectLinks(page, limit);
    console.log(`found ${links.length} links on the list page`);
    const urlOf = (s: string) => `${ORIGIN}/th-th/games/${s}/`;
    const inList = new Set(links.map(urlOf));
    const todo = links.slice(0, limit).map((s) => ({ url: urlOf(s), inSource: true }));
    // Games already in our file but gone from the list: still read their page (inSource=false). Not on partial runs.
    if (limit === Infinity) for (const o of old) if (!inList.has(o.sourceUrl)) todo.push({ url: o.sourceUrl, inSource: false });
    for (const [i, { url, inSource }] of todo.entries()) {
      await sleep(DELAY_MS);
      processed++;
      try {
        const rec = toRecord(await scrapeGame(page, url), url, checkedAt);
        if (rec) records.push({ rec, inSource });
        else skipped++;
      } catch (e) {
        skipped++;
        console.warn(`skip ${url}: ${(e as Error).message}${oldByUrl.has(url) ? " (old record kept)" : ""}`);
      }
      if ((i + 1) % 25 === 0) console.log(`  ${i + 1}/${todo.length}`);
    }
  } finally {
    await browser.close();
  }

  const taken = nintendoSlugs();
  const used = new Set(old.map((r) => r.slug));
  const incoming: Incoming<GameRecord>[] = records
    .sort((a, b) => a.rec.title.localeCompare(b.rec.title) || a.rec.sourceUrl.localeCompare(b.rec.sourceUrl))
    .map(({ rec, inSource }) => {
      const prev = oldByUrl.get(rec.sourceUrl);
      if (prev) return { record: { slug: prev.slug, ...rec }, inSource, meetsCriteria: true }; // slug never changes
      // Sony's own URL segment is stable and readable even when the product name is Thai.
      const base = slugify(new URL(rec.sourceUrl).pathname.split("/").filter(Boolean).pop() ?? rec.title);
      let slug = taken.has(base) ? `${base}-ps5` : base;
      for (let n = 2; used.has(slug); n++) slug = `${base}-ps5-${n}`;
      used.add(slug);
      return { record: { slug, ...rec }, inSource, meetsCriteria: true };
    });

  // Partial run (--limit): judge only the games that were read; the rest stay exactly as they were.
  const partial = limit !== Infinity;
  const touched = new Set(incoming.map((i) => i.record.sourceUrl));
  const { records: merged, summary } = mergeCatalog<GameRecord>({
    old: partial ? old.filter((o) => touched.has(o.sourceUrl)) : old,
    incoming,
    keyOf: (r) => r.sourceUrl,
    today: checkedAt,
    removed,
  });
  const byUrl = new Map(merged.map((r) => [r.sourceUrl, r]));
  const out: GameRecord[] = partial
    ? [...old.filter((o) => !removed.has(o.slug)).map((o) => byUrl.get(o.sourceUrl) ?? o), ...merged.filter((r) => !oldByUrl.has(r.sourceUrl))]
    : merged;
  if (!partial) out.sort((a, b) => a.title.localeCompare(b.title) || a.sourceUrl.localeCompare(b.sourceUrl));

  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify(out, null, 2) + "\n");
  console.log(
    `games: ${out.length} (pages read: ${processed}, skipped non-games/VR2-only/errors: ${skipped})\n` +
      `Thai text: ${out.filter((r) => r.thai.text === true).length}\n` +
      `Thai version in product name: ${out.filter((r) => r.thaiVersion).length}\n` +
      `no language info: ${out.filter((r) => r.languagesRaw === null).length}`,
  );
  console.log(formatSummary("playstation-th", summary));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
