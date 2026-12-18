// Copies the official Nintendo Thailand Switch 2 lists into JSON files.
// Run: npm run import:nintendo-th   (needs `npx playwright install chromium` once)
// Only what the page shows is stored: no genre, Thai-language support or prices.
// Games already in the files are never deleted (docs/data-policy.md): one that left the lineup stays with listing.inSource=false.
import { chromium } from "@playwright/test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeImage, type GameImage } from "./lib/image-hosts.ts";
import { formatSummary, loadRemoved, mergeCatalog, removedSlugs, type Incoming, type Listing } from "./lib/merge-catalog.ts";

type Format = "cartridge" | "digital";
type GameRecord = {
  slug: string;
  title: string;
  publisher: string;
  releaseDateTh: string;
  formats: Format[];
  bundle: boolean;
  image: GameImage | null; // cover from the lineup card itself (img-eshop.cdn.nintendo.net only)
  sourceUrl: string;
  checkedAt: string;
  listing?: Listing;
};
type RawCard = { label: string; title: string; date: string; publisher: string; img: string; imgW: number; imgH: number };

const BASE = "https://www.nintendo.com/th/games/switch2/lineup/index.html";
const TARGETS = [
  { category: "soft", file: "switch2-games.json" },
  { category: "edition", file: "switch2-editions.json" },
];
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data", "nintendo-th");

const REMOVED_FILE = join(OUT_DIR, "..", "removed.json");

const MONTHS: Record<string, number> = {
  มกราคม: 1, กุมภาพันธ์: 2, มีนาคม: 3, เมษายน: 4, พฤษภาคม: 5, มิถุนายน: 6,
  กรกฎาคม: 7, สิงหาคม: 8, กันยายน: 9, ตุลาคม: 10, พฤศจิกายน: 11, ธันวาคม: 12,
};

// "5 มิถุนายน 2025" -> "2025-06-05". The page shows Gregorian years; a Buddhist-era
// year (> 2400) is converted just in case.
function parseThaiDate(text: string): string {
  const m = text.trim().match(/^(\d{1,2})\s+(\S+)\s+(\d{4})$/);
  const month = m && MONTHS[m[2]];
  if (!m || !month) throw new Error(`Unrecognised date: "${text}"`);
  let year = Number(m[3]);
  if (year > 2400) year -= 543;
  return `${year}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

// "แบบตลับ" is only `cartridge` (unverified), never full-cartridge (AGENTS.md rule 1).
function parseLabel(label: string): { formats: Format[]; bundle: boolean } {
  const formats: Format[] = [];
  if (label.includes("แบบตลับ")) formats.push("cartridge");
  if (label.includes("ดาวน์โหลด")) formats.push("digital");
  if (formats.length === 0) throw new Error(`Unrecognised format label: "${label}"`);
  return { formats, bundle: label.includes("ชุดรวม") };
}

function slugify(title: string): string {
  const s = title
    .replace(/[™®©]/g, "") // NFKD would turn ™ into "tm"
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || "game-" + createHash("sha1").update(title).digest("hex").slice(0, 8);
}

async function scrape(category: string): Promise<RawCard[]> {
  const browser = await chromium.launch(
    process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {},
  );
  try {
    const page = await browser.newPage();
    await page.goto(`${BASE}?category=${category}`, { waitUntil: "networkidle" });
    await page.waitForSelector("li.software-schedule-card", { timeout: 30_000 });
    // wait until the card count stops changing
    let last = -1;
    for (let i = 0; i < 20; i++) {
      const n = await page.locator("li.software-schedule-card").count();
      if (n === last) break;
      last = n;
      await page.waitForTimeout(1000);
    }
    return await page.evaluate(() => {
      const text = (e: Element, sel: string) =>
        (e.querySelector(sel)?.textContent ?? "").replace(/\s+/g, " ").trim();
      return [...document.querySelectorAll("li.software-schedule-card")].map((e) => ({
        label: text(e, ".software-schedule-card-heading-txt__label"),
        title: text(e, ".software-schedule-card-ttl__label"),
        date: text(e, ".software-schedule-card-desc__label.--date"),
        publisher: text(e, ".software-schedule-card-desc__label.--maker"),
        // the <source> srcset is the card's full-size URL (no resize query); width/height are on the same tag
        img: e.querySelector("picture source")?.getAttribute("srcset")?.trim().split(/\s+/)[0] ?? "",
        imgW: Number(e.querySelector("picture source")?.getAttribute("width")),
        imgH: Number(e.querySelector("picture source")?.getAttribute("height")),
      }));
    });
  } finally {
    await browser.close();
  }
}

function mergeCards(cards: RawCard[], sourceUrl: string, checkedAt: string): Omit<GameRecord, "slug">[] {
  const byTitle = new Map<string, Omit<GameRecord, "slug">>();
  for (const c of cards) {
    if (!c.title || !c.date) throw new Error(`Card missing title/date: ${JSON.stringify(c)}`);
    const { formats, bundle } = parseLabel(c.label);
    const releaseDateTh = parseThaiDate(c.date);
    const prev = byTitle.get(c.title);
    if (!prev) {
      byTitle.set(c.title, { title: c.title, publisher: c.publisher, releaseDateTh, formats, bundle, image: makeImage("nintendo", c.img, c.imgW, c.imgH), sourceUrl, checkedAt });
      continue;
    }
    prev.formats = [...new Set([...prev.formats, ...formats])].sort() as Format[];
    prev.bundle ||= bundle;
    if (releaseDateTh < prev.releaseDateTh) prev.releaseDateTh = releaseDateTh; // earliest release
    if (!prev.publisher) prev.publisher = c.publisher;
    prev.image ??= makeImage("nintendo", c.img, c.imgW, c.imgH);
  }
  return [...byTitle.values()].sort((a, b) => a.releaseDateTh.localeCompare(b.releaseDateTh) || a.title.localeCompare(b.title));
}

async function main() {
  // --limit N: dry run. Prints N sample titles (with their image) and writes nothing.
  const li = process.argv.indexOf("--limit");
  const limit = li >= 0 ? Number(process.argv[li + 1]) : Infinity;
  if (!(limit > 0)) throw new Error("--limit needs a positive number");
  const checkedAt = new Date().toISOString().slice(0, 10);
  if (limit === Infinity) mkdirSync(OUT_DIR, { recursive: true });
  const removed = removedSlugs(loadRemoved(REMOVED_FILE));
  for (const { category, file } of TARGETS) {
    const sourceUrl = `${BASE}?category=${category}`;
    const cards = await scrape(category);
    const fresh = mergeCards(cards, sourceUrl, checkedAt);
    const path = join(OUT_DIR, file);
    const old: GameRecord[] = existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as GameRecord[]) : [];
    const oldTitles = new Set(old.map((r) => r.title));
    const used = new Set(old.map((r) => r.slug));
    // Old games keep their slug (URL). A new title gets a unique one; every card on the lineup page meets the owner's rule.
    const incoming: Incoming<GameRecord>[] = fresh.map((r) => {
      const base = slugify(r.title);
      let slug = base;
      if (!oldTitles.has(r.title)) {
        for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
        used.add(slug);
      }
      return { record: { slug, ...r }, inSource: true, meetsCriteria: true };
    });
    const { records, summary } = mergeCatalog<GameRecord>({
      old,
      incoming,
      keyOf: (r) => r.title,
      today: checkedAt,
      removed,
      combine: (o, f) => ({ ...o, ...f, image: f.image ?? o.image ?? null }),
    });
    records.sort((a, b) => a.releaseDateTh.localeCompare(b.releaseDateTh) || a.title.localeCompare(b.title));
    if (limit === Infinity) writeFileSync(path, JSON.stringify(records, null, 2) + "\n");
    const withCartridge = records.filter((r) => r.formats.includes("cartridge")).length;
    console.log(
      `${file}: ${cards.length} cards -> ${records.length} unique titles, ${withCartridge} with a cartridge, ${records.filter((r) => r.image).length} with an image`,
    );
    console.log(formatSummary(file, summary));
    for (const r of records.slice(0, limit === Infinity ? 0 : limit)) console.log(`  ${r.slug}: ${r.image ? JSON.stringify(r.image) : "no image"}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
