// Copies PS5 game facts from the official PlayStation Thailand pages into JSON.
// Run: npm run import:playstation-th [-- --limit N]   (needs `npx playwright install chromium` once)
// Only what the page states is stored; missing = null. No disc/digital format and no prices
// (the pages do not state them per game). --limit N fetches only the first N games (for tests).
import { chromium, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type GameRecord = {
  slug: string;
  title: string;
  platforms: ("PS5" | "PS4")[];
  publisher: string | null;
  releaseDate: string | null;
  thai: { text: boolean | null; voice: boolean | null };
  languagesRaw: string | null;
  sourceUrl: string;
  checkedAt: string;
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
const DELAY_MS = 1100; // >= 1 second between requests
const UA = "Keykura-importer/1.0 (+https://github.com/D34thZ/keykura; Thai game-info site)";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Same slug function as import-nintendo-th.ts.
// PlayStation TH appends the language list to some titles, e.g. "Aces of Thunder (English)".
// The same list is stored in languagesRaw, so drop it from the title only when every word is a language word.
const LANG_WORDS = /^(?:english|thai|japanese|korean|chinese|simplified|traditional|french|german|italian|spanish|portuguese|russian|polish|arabic|dutch|turkish|indonesian|vietnamese|malay|brazil|brazilian|mexico|latin|american|france|and)$/i;
function cleanTitle(raw: string): string {
  const m = raw.match(/^(.*\S)\s*\(([^()]*)\)\s*$/);
  if (!m) return raw;
  const words = m[2].split(/[\s,/&]+/).filter(Boolean);
  return words.length > 0 && words.every((w) => LANG_WORDS.test(w)) ? m[1] : raw;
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

  const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  const records: Omit<GameRecord, "slug">[] = [];
  let skipped = 0;
  try {
    const ctx = await browser.newContext({ userAgent: UA, locale: "th-TH" });
    const page = await ctx.newPage();
    const links = await collectLinks(page, limit);
    console.log(`found ${links.length} links on the list page`);
    const todo = links.slice(0, limit);
    for (const [i, s] of todo.entries()) {
      await sleep(DELAY_MS);
      const url = `${ORIGIN}/th-th/games/${s}/`;
      try {
        const rec = toRecord(await scrapeGame(page, url), url, checkedAt);
        if (rec) records.push(rec);
        else skipped++;
      } catch (e) {
        skipped++;
        console.warn(`skip ${url}: ${(e as Error).message}`);
      }
      if ((i + 1) % 25 === 0) console.log(`  ${i + 1}/${todo.length}`);
    }
  } finally {
    await browser.close();
  }

  const taken = nintendoSlugs();
  const used = new Set<string>();
  const out: GameRecord[] = records
    .sort((a, b) => a.title.localeCompare(b.title) || a.sourceUrl.localeCompare(b.sourceUrl))
    .map((r) => {
      const base = slugify(r.title);
      let slug = taken.has(base) ? `${base}-ps5` : base;
      for (let n = 2; used.has(slug); n++) slug = `${base}-ps5-${n}`;
      used.add(slug);
      return { slug, ...r };
    });

  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(out, null, 2) + "\n");
  console.log(
    `games: ${out.length} (skipped non-games/VR2-only/errors: ${skipped})\n` +
      `Thai text: ${out.filter((r) => r.thai.text === true).length}\n` +
      `no language info: ${out.filter((r) => r.languagesRaw === null).length}`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
