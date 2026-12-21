// Xbox games from the Microsoft Store Thailand (THB, public, no login).
// Run: npm run import:msstore-th [-- --limit N] [-- --only slug,slug] [-- --depth N] [-- --out PATH]
//   (needs `npx playwright install chromium` once)
//
// 1. Lists  https://www.microsoft.com/en-th/store/{top-paid,most-played,deals}/games/xbox?skipitems=N  (50 cards per page,
//    followed page by page until --depth items per list, default 200). The cards are server-rendered; rank = position in the list.
// 2. Each product page  /en-th/p/<slug>/<productId>  redirects to xbox.com/th-TH/games/store/...  and embeds
//    `window.__PRELOADED_STATE__`; we read core2.products.productSummaries[<ID>] (price, ratings, languages, publisher …)
//    instead of scraping text. Only the Game Pass plan names come from the rendered text ("รวมอยู่ใน <plan>").
// 3. Filters: in the top 50 of "top paid" or "most played", type game (not DLC/add-on/app/demo/bundle), no adult-only/sexual
//    content, and not rated below 3.5★ when at least 50 reviews back that score (owner, 17 Dec 2026). Low-rated games are
//    not added (a game already in our file is never deleted: it stays with status "below-rating" and listing.meetsCriteria=false). The report always prints the rating distribution so the bar can be chosen from facts.
// Output: src/data/msstore-th/xbox-games.json (or --out PATH). Always merged into the existing file; see scripts/lib/merge-catalog.ts.
import { chromium, type Page } from "@playwright/test";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bangkokDate, sleep } from "./lib/eshop-th.ts";
import type { GameImage } from "./lib/image-hosts.ts";
import type { GameMedia, MediaFile } from "./lib/media.ts";
import { formatSummary, loadRemoved, mergeCatalog, removedSlugs, type Incoming, type Listing } from "./lib/merge-catalog.ts";
import {
  coverOf,
  mediaOf,
  videoDiagnosis,
  adultReason, gamePassNames, isFirstParty, meetsRating, notGameReason, platformsOf, preloadedState, priceOf, ratingOf,
  slugFromUrl, thaiOf, uniqueSlug, type Card, type Price, type Status, type Summary, type Thai,
} from "./lib/msstore-th.ts";

const UA = "Keykura-importer/1.0 (+https://github.com/D34thZ/keykura)";
const BASE = "https://www.microsoft.com/en-th";
const LISTS = ["top-paid", "most-played", "deals"] as const;
type ListName = (typeof LISTS)[number];
const DELAY_MS = 1600; // >= 1.5 s between requests
const PAGE_SIZE = 50;

type Record = {
  slug: string;
  productId: string;
  title: string;
  publisher: string | null;
  developer: string | null;
  releaseDate: string | null;
  platforms: string[];
  thai: Thai;
  price: Price | null;
  gamePass: string[];
  rating: { stars: number | null; count: number | null };
  firstParty: boolean;
  lists: { topPaidRank: number | null; mostPlayedRank: number | null; onDealsList: boolean };
  status: Status;
  note: string | null;
  image: GameImage | null; // poster / box art from productSummaries (store-images.s-microsoft.com only)
  sourceUrl: string;
  checkedAt: string;
  listing?: Listing;
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_FILE = join(ROOT, "src", "data", "msstore-th", "xbox-games.json");
const freshMedia = new Map<string, GameMedia>(); // productId -> media read this run (goes to media.json, not into the games file)
const REMOVED_FILE = join(ROOT, "src", "data", "removed.json");
const OTHER_DIRS = ["nintendo-th", "playstation-th", "steam-th"].map((d) => join(ROOT, "src", "data", d));

let last = 0;
async function throttle() {
  const wait = last + DELAY_MS - Date.now();
  if (wait > 0) await sleep(wait);
  last = Date.now();
}

/** Slugs already used by the other sources (their data files), so a clash can get `-xbox`. */
function takenSlugs(): Set<string> {
  const taken = new Set<string>();
  for (const dir of OTHER_DIRS) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
      try {
        const data = JSON.parse(readFileSync(join(dir, f), "utf8"));
        if (Array.isArray(data)) for (const r of data) if (typeof r?.slug === "string") taken.add(r.slug);
      } catch {
        /* not a game list (e.g. price history) */
      }
    }
  }
  return taken;
}

/** Walks one list page by page until `depth` cards (or the list ends). */
// Selection rule chosen by the owner on 17 Dec 2026 (Thai-store review counts are too small for a review-count bar):
const TOP_N = 50; // top 50 of each popularity list
const MIN_STARS = 3.5; // ...minus games rated below 3.5★
const MIN_REVIEWS_TO_JUDGE = 50; // ...but only when at least 50 reviews back that score

async function readList(page: Page, list: ListName, depth: number): Promise<Card[]> {
  const cards: Card[] = [];
  for (let skip = 0; skip < depth; skip += PAGE_SIZE) {
    await throttle();
    const url = `${BASE}/store/${list}/games/xbox${skip ? `?skipitems=${skip}` : ""}`;
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
    if (!res || !res.ok()) throw new Error(`HTTP ${res?.status()} for ${url}`);
    await page.waitForSelector("[data-bi-pid]", { state: "attached", timeout: 15_000 }).catch(() => {});
    const raw = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("[data-bi-pid]")].map((el) => ({
        pos: Number(el.getAttribute("data-bi-carpos")),
        title: el.getAttribute("data-bi-prdname") ?? "",
        href: el.querySelector<HTMLAnchorElement>('a[href*="/p/"]')?.href ?? "",
      })),
    );
    let got = 0;
    for (const c of raw) {
      const id = slugFromUrl(c.href);
      if (!id || !Number.isFinite(c.pos)) continue;
      cards.push({ productId: id.productId, slug: id.slug, title: c.title, url: c.href, rank: skip + c.pos + 1 });
      got++;
    }
    if (got === 0) break; // end of the list
  }
  return cards.filter((c) => c.rank <= depth);
}

type Fetched = { summary: Summary; pageText: string; finalUrl: string };
async function readProduct(page: Page, url: string, productId: string): Promise<Fetched | null> {
  await throttle();
  const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
  if (!res || !res.ok()) throw new Error(`HTTP ${res?.status()} for ${url}`);
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
  const state = preloadedState(await page.content());
  const summary: Summary | undefined = state?.core2?.products?.productSummaries?.[productId];
  if (!summary) return null;
  return { summary, pageText: await page.innerText("body").catch(() => ""), finalUrl: page.url() };
}

function buildRecord(c: Card, f: Fetched, lists: Record["lists"], slug: string, checkedAt: string, status: Status): Record {
  const s = f.summary;
  const { price, note: priceNote } = priceOf(s);
  const gp = gamePassNames(f.pageText, s.includedWithPassesProductIds);
  const publisher = s.publisherName?.trim() || null;
  const notes = [priceNote, gp.note].filter(Boolean);
  return {
    slug,
    productId: c.productId,
    title: s.title ?? c.title,
    publisher,
    developer: s.developerName?.trim() || null,
    releaseDate: s.releaseDate ? s.releaseDate.slice(0, 10) : null,
    platforms: platformsOf(s),
    thai: thaiOf(s),
    price,
    gamePass: gp.names,
    rating: ratingOf(s),
    firstParty: isFirstParty(publisher),
    lists,
    status,
    note: notes.join(" | ") || null,
    image: coverOf(s),
    sourceUrl: f.finalUrl.split("?")[0],
    checkedAt,
  };
}

async function main() {
  const arg = (n: string) => {
    const i = process.argv.indexOf(n);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  const num = (n: string, def: number) => {
    const v = arg(n) === undefined ? def : Number(arg(n));
    if (!(v >= 0)) throw new Error(`${n} needs a number`);
    return v;
  };
  const limit = arg("--limit") !== undefined ? num("--limit", 0) : Infinity;
  if (limit === 0) throw new Error("--limit needs a positive number");
  const only = arg("--only")?.split(",").map((s) => s.trim()).filter(Boolean);
  const depth = Math.max(1, num("--depth", TOP_N));
  const minStars = MIN_STARS;
  const minReviews = MIN_REVIEWS_TO_JUDGE;
  const outFile = arg("--out") ?? OUT_FILE;
  const partial = only !== undefined || limit !== Infinity;
  const checkedAt = bangkokDate();

  const old = new Map<string, Record>();
  if (existsSync(OUT_FILE)) for (const r of JSON.parse(readFileSync(OUT_FILE, "utf8")) as Record[]) old.set(r.productId, r);
  const taken = takenSlugs();

  const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  const incoming: Incoming<Record>[] = [];
  const results: Record[] = []; // fresh records, for the report
  const rejected: { title: string; productId: string; why: string }[] = [];
  const seen: { stars: number | null; count: number | null }[] = []; // every real game that was read (rating distribution)
  let errors = 0;
  let blocked = 0;
  let candidatesTotal = 0;
  try {
    const ctx = await browser.newContext({ userAgent: UA, locale: "en-TH" });
    const page = await ctx.newPage();

    // 1) lists -> candidates
    const listDepth = limit === Infinity ? depth : Math.min(depth, Math.ceil(limit / PAGE_SIZE) * PAGE_SIZE);
    const byList = {} as { [K in ListName]: Card[] };
    for (const l of LISTS) {
      byList[l] = await readList(page, l, listDepth);
      console.log(`list ${l}: ${byList[l].length} cards`);
    }
    const cand = new Map<string, { card: Card; lists: Record["lists"] }>();
    const maxLen = Math.max(...LISTS.map((l) => byList[l].length));
    for (let i = 0; i < maxLen; i++) {
      // round-robin so that --limit still samples every list
      for (const l of LISTS) {
        const card = byList[l][i];
        if (!card) continue;
        const e = cand.get(card.productId) ?? { card, lists: { topPaidRank: null, mostPlayedRank: null, onDealsList: false } };
        if (l === "top-paid") e.lists.topPaidRank = card.rank;
        else if (l === "most-played") e.lists.mostPlayedRank = card.rank;
        else e.lists.onDealsList = true;
        cand.set(card.productId, e);
      }
    }
    // Owner's rule (17 Dec 2026): popular in Thailand = top TOP_N of "top paid" or "most played" on Microsoft Store TH.
    // The deals list only adds the onDealsList flag; it never brings a game in by itself.
    let todo = [...cand.values()].filter(
      (e) => (e.lists.topPaidRank !== null && e.lists.topPaidRank <= TOP_N) || (e.lists.mostPlayedRank !== null && e.lists.mostPlayedRank <= TOP_N),
    );
    candidatesTotal = todo.length;
    if (only) {
      const wanted = new Set(only);
      todo = todo.filter((e) => wanted.has(e.card.slug) || wanted.has(old.get(e.card.productId)?.slug ?? ""));
      const missing = only.filter((s) => !todo.some((e) => e.card.slug === s || old.get(e.card.productId)?.slug === s));
      if (missing.length) throw new Error(`slug(s) not found in the lists (try a larger --depth): ${missing.join(", ")}`);
    }
    todo = todo.slice(0, limit);

    // 2) product pages. Games already in our file but outside today's lists are read too (inSource=false).
    const inTodo = new Set(todo.map((e) => e.card.productId));
    const inLists = new Set(cand.keys());
    if (!partial) {
      for (const o of old.values()) {
        if (inTodo.has(o.productId)) continue;
        const lists = { topPaidRank: null, mostPlayedRank: null, onDealsList: false };
        const card: Card = { productId: o.productId, slug: o.slug, title: o.title, url: o.sourceUrl, rank: 0 };
        todo.push({ card, lists: inLists.has(o.productId) ? cand.get(o.productId)!.lists : lists });
      }
    }
    for (const [i, { card, lists }] of todo.entries()) {
      const prev = old.get(card.productId);
      const inSource = inTodo.has(card.productId);
      try {
        const f = await readProduct(page, card.url, card.productId);
        if (!f) {
          blocked++;
          rejected.push({ title: card.title, productId: card.productId, why: "ไม่มีข้อมูล __PRELOADED_STATE__ ในหน้า" });
          continue;
        }
        const s = f.summary;
        const bad = notGameReason(s);
        const adult = adultReason(s);
        if (!prev && (bad || adult)) {
          rejected.push({ title: s.title ?? card.title, productId: card.productId, why: bad ? `ไม่ใช่เกม (${bad})` : `adult/เนื้อหาทางเพศ (${adult})` });
          continue;
        }
        const rating = ratingOf(s);
        if (!bad && !adult) seen.push(rating);
        // "not hated": drop only when enough Thai-store reviews exist to trust a low score
        const hated = rating.stars !== null && (rating.count ?? 0) >= MIN_REVIEWS_TO_JUDGE && rating.stars < MIN_STARS;
        const pass = !bad && !adult && !hated;
        if (!prev && !pass) {
          rejected.push({ title: s.title ?? card.title, productId: card.productId, why: `คะแนนต่ำ (${rating.stars}★ จาก ${rating.count} รีวิว)` });
          continue;
        }
        // a game already in our file keeps its slug (URL); a new one gets a unique slug
        let slug = prev?.slug ?? uniqueSlug(card.slug, taken);
        // two products can share one URL slug: the later one gets its productId appended (slugs must stay unique in our file)
        const clash = (x: string) => results.some((r) => r.slug === x) || [...old.values()].some((r) => r.slug === x && r.productId !== card.productId);
        if (!prev && clash(slug)) slug = `${slug}-${card.productId.toLowerCase()}`;
        const status: Status = bad ? "not-game" : adult ? "adult" : hated ? "below-rating" : "ok";
        const rec = buildRecord(card, f, lists, slug, checkedAt, status);
        const media = mediaOf(s, checkedAt);
        if (media) freshMedia.set(rec.slug, media);
        if (!media?.items.some((i) => i.type === "video")) console.log(`no video ${rec.slug}: ${videoDiagnosis(s)}`);
        results.push(rec);
        incoming.push({ record: rec, inSource, meetsCriteria: pass });
      } catch (e) {
        errors++;
        console.warn(`error ${card.slug}: ${(e as Error).message} (keeps the old record, if any)`);
      }
      if ((i + 1) % 10 === 0) console.log(`  ${i + 1}/${todo.length}`);
    }
  } finally {
    await browser.close();
  }

  // Merge with the old file: nothing already in it is deleted (docs/data-policy.md). A partial run (--limit/--only) only
  // judges the games it actually read; the others are left exactly as they were.
  const removed = removedSlugs(loadRemoved(REMOVED_FILE));
  const touched = new Set(incoming.map((i) => i.record.productId));
  const oldList = [...old.values()];
  const { records: merged, summary } = mergeCatalog<Record>({
    old: partial ? oldList.filter((o) => touched.has(o.productId)) : oldList,
    incoming,
    keyOf: (r) => r.productId,
    today: checkedAt,
    removed,
  });
  const mergedByKey = new Map(merged.map((r) => [r.productId, r]));
  const out = partial
    ? [...oldList.filter((o) => !removed.has(o.slug)).map((o) => mergedByKey.get(o.productId) ?? o), ...merged.filter((r) => !old.has(r.productId))]
    : merged;
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify(out, null, 2) + "\n");
  console.log(formatSummary("msstore-th", summary));
  // Gallery media: refreshed when the store gave some, otherwise the old entry stays (keep rule, #83).
  const mediaFile = join(dirname(outFile), "media.json");
  const media: MediaFile = existsSync(mediaFile) ? (JSON.parse(readFileSync(mediaFile, "utf8")) as MediaFile) : {};
  for (const [slug, m] of freshMedia) media[slug] = m;
  const keptMedia: MediaFile = {};
  for (const r of out) if (media[r.slug]) keptMedia[r.slug] = media[r.slug];
  writeFileSync(mediaFile, JSON.stringify(keptMedia, null, 2) + "\n");
  for (const [slug, m] of freshMedia) console.log(`media ${slug}: ${m.items.filter((i) => i.type === "image").length} images, ${m.items.filter((i) => i.type === "video").length} videos | e.g. ${m.items[0].type === "video" ? m.items[0].src : m.items[0].url}`);

  // Report
  console.log("\ntitle | price | gamePass | thai (ui/audio/sub) | rating | firstParty | status | slug");
  for (const r of results) {
    const p = r.price;
    const price = !p ? "-" : p.kind === "free" ? "ฟรี" : p.regular ? `${p.amount} (ปกติ ${p.regular}, -${p.discountPercent}%)` : `${p.amount}`;
    const t = r.thai;
    const thai = t.interface === null ? "ไม่มีตารางภาษา" : [t.interface, t.audio, t.subtitles].map((b) => (b ? "✓" : "✗")).join("/");
    console.log([r.title, price, r.gamePass.join(",") || "-", thai, `${r.rating.stars ?? "-"}★ ${r.rating.count ?? 0}`, r.firstParty ? "ใช่" : "-", r.status, r.slug, r.image?.url ?? "no image"].join(" | "));
    if (r.note) console.log(`    note: ${r.note}`);
  }
  const reasons = new Map<string, number>();
  for (const r of rejected) reasons.set(r.why.replace(/\(.*$/, "").trim(), (reasons.get(r.why.replace(/\(.*$/, "").trim()) ?? 0) + 1);
  const n = (f: (r: Record) => boolean) => results.filter(f).length;
  console.log(
    `\n${partial ? "partial run (merged into file)" : "full run"}: candidates ${candidatesTotal}, read ${results.length + rejected.length - blocked}, kept ${results.length}, errors ${errors}, blocked/no-data ${blocked}\n` +
      `rejected: ${[...reasons].map(([k, v]) => `${k} ${v}`).join(", ") || "-"}\n` +
      `kept: thai UI ${n((r) => r.thai.interface === true)}, thai audio ${n((r) => r.thai.audio === true)}, thai subtitles ${n((r) => r.thai.subtitles === true)}, ` +
      `ไม่มีตารางภาษา ${n((r) => r.thai.interface === null)}, gamePass ${n((r) => r.gamePass.length > 0)}, firstParty ${n((r) => r.firstParty)}, ` +
      `on sale ${n((r) => r.price?.kind === "paid" && r.price.regular !== null)}, no price ${n((r) => r.price === null)}`,
  );
  const bucket = (lo: number, hi: number) => seen.filter((r) => (r.count ?? 0) >= lo && (r.count ?? 0) <= hi).length;
  console.log(
    `rating distribution of the ${seen.length} games read (count of user ratings the page shows): ` +
      `0: ${bucket(0, 0)}, 1-99: ${bucket(1, 99)}, 100-999: ${bucket(100, 999)}, 1000-9999: ${bucket(1000, 9999)}, >=10000: ${bucket(10_000, Infinity)}; ` +
      `>=${minStars}★ and >=${minReviews}: ${seen.filter((r) => meetsRating(r, minStars, minReviews)).length}; ` +
      `>=${minStars}★ and >=1000: ${seen.filter((r) => meetsRating(r, minStars, 1000)).length}; >=${minStars}★ and >=100: ${seen.filter((r) => meetsRating(r, minStars, 100)).length}`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
