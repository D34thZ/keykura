// Copies PC game facts from public Steam store endpoints into JSON.
// Run: npm run import:steam-th [-- --limit N]
// Only what Steam states is stored; missing = null. Review data comes from the search results
// (span.search_review_summary tooltip) - the appreviews endpoint redirects to the home page.
// --limit N = at most N appids get an appdetails request (and fewer search pages are read, for tests).
// --out PATH = write to PATH instead of src/data (use with --limit for a safe trial run; never commit the result).
// --only-old = skip new candidates; only refresh games already in the file (with --limit it still caps requests).
// Games already in the file are NEVER deleted (docs/data-policy.md): see scripts/lib/merge-catalog.ts.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeImage, type GameImage } from "./lib/image-hosts.ts";
import { buildMedia, mediaImage, mediaVideo, type MediaFile } from "./lib/media.ts";
import { formatSummary, loadRemoved, mergeCatalog, removedSlugs, type Incoming, type Listing } from "./lib/merge-catalog.ts";

// ---- Selection rules (set by the owner: big games people like, no hated games) ----
const TOP_SELLERS_TH = 300; // list A: top sellers in Thailand
const THAI_LIST_SIZE = 500; // list B: top sellers that support Thai
const REQUIRED_TYPE = "game";
// Owner (15 Dec 2026): big, well-loved games only -> at least 50,000 reviews
const MIN_REVIEWS = 50_000;
const MIN_POSITIVE_RATIO = 0.8;
const ADULT_DESCRIPTOR_IDS = [3, 4]; // Steam content descriptors for adult content
const PAGE_SIZE = 50;
const DELAY_MS = 1600; // >= 1.5 s between requests
const RETRY_WAIT_MS = 60_000; // after HTTP 429
const MAX_RETRIES = 3;
const UA = "Keykura-importer/1.0 (+https://github.com/D34thZ/keykura; Thai game-info site)";

type Reviews = { total: number; positivePct: number; summary: string; source: "steam-search" };
type Price =
  | { free: true }
  | { free: false; currency: "THB"; initial: number; final: number; discountPercent: number }
  | null;
type GameRecord = {
  slug: string;
  appid: number;
  title: string;
  developers: string[];
  publishers: string[];
  releaseDate: string | null;
  releaseDateRaw: string | null;
  thai: { interface: boolean; audio: boolean };
  languagesRaw: string;
  price: Price;
  reviews: Reviews;
  lists: { topSellerRankTh: number | null; thaiList: boolean };
  image: GameImage | null; // appdetails `header_image` (landscape); appdetails gives no size, so width/height stay null
  sourceUrl: string;
  checkedAt: string;
  priceCheckedAt?: string;
  listing?: Listing;
};
type Candidate = { appid: number; name: string; reviews: Reviews | null; rankTh: number | null; thaiList: boolean };

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_FILE = join(ROOT, "src", "data", "steam-th", "pc-games.json");
const REMOVED_FILE = join(ROOT, "src", "data", "removed.json");
const SEARCH = "https://store.steampowered.com/search/results/";
const DETAILS = "https://store.steampowered.com/api/appdetails";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastRequest = 0;

async function politeFetch(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const wait = lastRequest + DELAY_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" }, redirect: "manual" });
    if (res.status === 429 && attempt < MAX_RETRIES) {
      console.warn(`429 from Steam, waiting ${RETRY_WAIT_MS / 1000}s (retry ${attempt + 1}/${MAX_RETRIES})`);
      await sleep(RETRY_WAIT_MS);
      continue;
    }
    return res;
  }
}

async function getJson(url: string): Promise<unknown> {
  const res = await politeFetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`endpoint not serving JSON: ${url}`);
  }
}

// Same slug function as import-nintendo-th.ts / import-playstation-th.ts.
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

function existingConsoleSlugs(): Set<string> {
  const out = new Set<string>();
  for (const sub of ["nintendo-th", "playstation-th"]) {
    const dir = join(ROOT, "src", "data", sub);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      for (const r of JSON.parse(readFileSync(join(dir, f), "utf8")) as { slug: string }[]) out.add(r.slug);
    }
  }
  return out;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}
const stripTags = (s: string) => decodeEntities(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

// "Very Positive<br>92% of the 1,234,567 user reviews for this game are positive."
export function parseReviewTooltip(raw: string): Reviews | null {
  const text = decodeEntities(raw);
  const [summaryPart, ...rest] = text.split(/<br\s*\/?>/i);
  const m = rest.join(" ").match(/(\d+)%\s+of\s+the\s+([\d,.\s]+?)\s+user reviews/i);
  const summary = summaryPart.trim();
  if (!m || !summary) return null;
  const total = Number(m[2].replace(/[^\d]/g, ""));
  const pct = Number(m[1]);
  if (!Number.isFinite(total) || total <= 0 || pct > 100) return null;
  return { total, positivePct: pct, summary, source: "steam-search" };
}

type Row = { appid: number; name: string; reviews: Reviews | null };
function parseSearchHtml(html: string): Row[] {
  const rows: Row[] = [];
  const parts = html.split(/(?=<a\b[^>]*\bsearch_result_row\b)/);
  for (const part of parts) {
    const id = part.match(/data-ds-appid="(\d+)"/) ?? part.match(/\/apps?\/(\d+)\//);
    if (!id || !/^<a\b/.test(part)) continue;
    const name = part.match(/<span class="title">([\s\S]*?)<\/span>/);
    const tip = part.match(/search_review_summary[^>]*data-tooltip-html="([^"]*)"/);
    rows.push({
      appid: Number(id[1]),
      name: name ? stripTags(name[1]) : "",
      reviews: tip ? parseReviewTooltip(tip[1]) : null,
    });
  }
  return rows;
}

async function readList(thaiOnly: boolean, size: number): Promise<Row[]> {
  const out: Row[] = [];
  const seen = new Set<number>();
  for (let start = 0; out.length < size; start += PAGE_SIZE) {
    const params = `filter=topsellers&cc=th&l=english&category1=998${thaiOnly ? "&supportedlang=thai" : ""}&infinite=1&start=${start}&count=${PAGE_SIZE}`;
    const data = (await getJson(`${SEARCH}?${params}`)) as { results_html?: string; items?: { name?: string; logo?: string }[] };
    let rows = data.results_html ? parseSearchHtml(data.results_html) : [];
    if (!rows.length && data.items?.length) {
      // No HTML rows: appid from the logo URL; no review data -> will be rejected as `reviews`.
      rows = data.items.flatMap((it) => {
        const id = it.logo?.match(/\/apps\/(\d+)\//);
        return id ? [{ appid: Number(id[1]), name: it.name ?? "", reviews: null }] : [];
      });
    }
    if (!rows.length) break;
    for (const r of rows) {
      if (seen.has(r.appid)) continue;
      seen.add(r.appid);
      out.push(r);
    }
  }
  return out.slice(0, size);
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// "Aug 21, 2012" / "21 Aug, 2012" -> "2012-08-21". Anything else -> null (never guess).
function parseDate(text: string | null): string | null {
  if (!text) return null;
  const t = text.trim();
  const a = t.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  const b = t.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/);
  const [mon, day, year] = a ? [a[1], a[2], a[3]] : b ? [b[2], b[1], b[3]] : [null, null, null];
  if (!mon || !day || !year) return null;
  const mi = MONTHS.indexOf(mon.slice(0, 3).toLowerCase());
  const d = Number(day);
  if (mi < 0 || d < 1 || d > 31) return null;
  return `${year}-${String(mi + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// "English<strong>*</strong>, Thai, ..." -> Thai in list = interface; "Thai*" = full audio.
function parseThai(languagesRaw: string): { interface: boolean; audio: boolean } {
  const m = languagesRaw.match(/(?:^|[,;]\s*)Thai(\s*\*)?\s*(?=,|;|$|\s)/i);
  return { interface: !!m, audio: !!m?.[1] };
}

type Details = {
  type?: string;
  header_image?: string;
  name?: string;
  is_free?: boolean;
  developers?: string[];
  publishers?: string[];
  release_date?: { date?: string };
  supported_languages?: string;
  price_overview?: { currency?: string; initial?: number; final?: number; discount_percent?: number };
  content_descriptors?: { ids?: number[] };
  screenshots?: { path_thumbnail?: string; path_full?: string }[];
  movies?: { name?: string; thumbnail?: string; mp4?: { max?: string; "480"?: string }; webm?: { max?: string; "480"?: string }; hls_h264?: string }[];
};

// Gallery media (issue #89). Steam now only serves DASH/HLS for trailers (no mp4/webm in appdetails); we keep the HLS master playlist,
// which the page plays natively where the browser can (Safari/iOS) and skips elsewhere. Older mp4/webm fields are preferred when present.
export function steamMedia(d: Details, checkedAt: string) {
  const videos = (d.movies ?? []).map((m) =>
    mediaVideo("steam", { src: m.mp4?.max ?? m.webm?.max ?? m.hls_h264, poster: m.thumbnail, title: m.name }),
  );
  const images = (d.screenshots ?? []).map((x) => mediaImage("steam", x.path_full, x.path_thumbnail));
  return buildMedia("steam", checkedAt, videos, images);
}

function toPrice(d: Details): Price {
  if (d.is_free) return { free: true };
  const p = d.price_overview;
  if (!p || p.currency !== "THB" || typeof p.initial !== "number" || typeof p.final !== "number") return null;
  return { free: false, currency: "THB", initial: p.initial / 100, final: p.final / 100, discountPercent: p.discount_percent ?? 0 };
}

async function main() {
  const limitIdx = process.argv.indexOf("--limit");
  const limit = limitIdx > -1 ? Number(process.argv[limitIdx + 1]) : Infinity;
  if (!(limit > 0)) throw new Error("--limit needs a positive number");
  const checkedAt = new Date().toISOString();

  const listA = await readList(false, Number.isFinite(limit) ? Math.min(TOP_SELLERS_TH, limit) : TOP_SELLERS_TH);
  const listB = await readList(true, Number.isFinite(limit) ? Math.min(THAI_LIST_SIZE, limit) : THAI_LIST_SIZE);

  const cands = new Map<number, Candidate>();
  listA.forEach((r, i) => cands.set(r.appid, { appid: r.appid, name: r.name, reviews: r.reviews, rankTh: i + 1, thaiList: false }));
  for (const r of listB) {
    const c = cands.get(r.appid);
    if (c) {
      c.thaiList = true;
      c.reviews ??= r.reviews;
    } else cands.set(r.appid, { appid: r.appid, name: r.name, reviews: r.reviews, rankTh: null, thaiList: true });
  }
  console.log(`Candidates: A=${listA.length} B=${listB.length} union=${cands.size}`);

  const reject = { type: 0, reviews: 0, score: 0, adult: 0, error: 0 };
  const onlyOld = process.argv.includes("--only-old");
  const outIdx = process.argv.indexOf("--out");
  const outFile = outIdx > -1 ? process.argv[outIdx + 1] : OUT_FILE;
  if (!outFile) throw new Error("--out needs a path");
  const today = checkedAt.slice(0, 10);

  const old: GameRecord[] = existsSync(OUT_FILE) ? (JSON.parse(readFileSync(OUT_FILE, "utf8")) as GameRecord[]) : [];
  const oldByAppid = new Map(old.map((r) => [r.appid, r]));
  const removed = loadRemoved(REMOVED_FILE);
  const removedSet = removedSlugs(removed);

  // Step 1: reviews from the search results (no extra request). Owner's criteria for NEW games.
  const passReviews = (c: Candidate) => !!c.reviews && c.reviews.total >= MIN_REVIEWS && c.reviews.positivePct / 100 >= MIN_POSITIVE_RATIO;
  const toFetch: Candidate[] = [];
  for (const c of cands.values()) {
    if (passReviews(c)) toFetch.push(c);
    else if (oldByAppid.has(c.appid)) toFetch.push(c); // already ours: refresh anyway, meetsCriteria=false
    else if (!c.reviews || c.reviews.total < MIN_REVIEWS) reject.reviews++;
    else reject.score++;
  }
  // Old games that fell out of both lists: still read their appdetails (price, languages ...).
  for (const o of old) if (!cands.has(o.appid)) toFetch.push({ appid: o.appid, name: o.title, reviews: null, rankTh: null, thaiList: false });
  // Step 2: appdetails only for those. With --limit the old games go first so a trial run proves they stay.
  const isOld = (c: Candidate) => oldByAppid.has(c.appid);
  const queue = toFetch.filter((c) => (onlyOld ? isOld(c) : true)).sort((x, y) => Number(isOld(y)) - Number(isOld(x)));
  const taken = queue.slice(0, Number.isFinite(limit) ? limit : undefined);
  const consoleSlugs = existingConsoleSlugs();
  const usedSlugs = new Set(old.map((r) => r.slug));
  const incoming: Incoming<GameRecord>[] = [];
  const mediaFile = join(dirname(outFile), "media.json");
  const media: MediaFile = existsSync(mediaFile) ? (JSON.parse(readFileSync(mediaFile, "utf8")) as MediaFile) : {};
  const mediaSeen: string[] = [];

  for (const c of taken) {
    const prev = oldByAppid.get(c.appid);
    try {
      const data = (await getJson(`${DETAILS}?appids=${c.appid}&cc=th&l=english`)) as Record<string, { success?: boolean; data?: Details }>;
      const entry = data[String(c.appid)];
      if (!entry?.success || !entry.data) throw new Error("appdetails unsuccessful");
      const d = entry.data;
      let meets: boolean | null = cands.has(c.appid) ? passReviews(c) : null;
      if (d.type !== REQUIRED_TYPE) { if (!prev) { reject.type++; continue; } meets = false; }
      if (d.content_descriptors?.ids?.some((id) => ADULT_DESCRIPTOR_IDS.includes(id))) { if (!prev) { reject.adult++; continue; } meets = false; }
      const title = d.name ?? c.name;
      let slug = prev?.slug ?? slugify(title);
      if (!prev) {
        if (consoleSlugs.has(slug)) slug += "-pc";
        if (usedSlugs.has(slug)) slug = slug.replace(/(-pc)?$/, "") + "-pc-2";
        usedSlugs.add(slug);
      }
      const languagesRaw = stripTags((d.supported_languages ?? "").replace(/<br\s*\/?>[\s\S]*$/i, ""));
      const raw = (d.supported_languages ?? "").replace(/<br\s*\/?>[\s\S]*$/i, "").replace(/<strong>\s*\*\s*<\/strong>/gi, "*");
      const dateRaw = d.release_date?.date?.trim() || null;
      const inList = cands.has(c.appid);
      const m = steamMedia(d, checkedAt);
      if (m) {
        media[slug] = m; // media is refreshed every run; when Steam gives none the old entry stays (keep rule, #83)
        mediaSeen.push(`${title}: ${m.items.filter((i) => i.type === "image").length} images, ${m.items.filter((i) => i.type === "video").length} videos | e.g. ${m.items[0].type === "video" ? (m.items[0].src ?? m.items[0].youtubeId) : m.items[0].url}`);
      }
      incoming.push({
        inSource: inList,
        meetsCriteria: meets,
        record: {
          slug,
          appid: c.appid,
          title,
          developers: d.developers ?? [],
          publishers: d.publishers ?? [],
          releaseDate: parseDate(dateRaw),
          releaseDateRaw: dateRaw,
          thai: parseThai(stripTags(raw)),
          languagesRaw,
          price: toPrice(d),
          // reviews only come from the search results; a game outside the lists keeps its last known reviews
          reviews: c.reviews ?? prev?.reviews ?? { total: 0, positivePct: 0, summary: "", source: "steam-search" },
          lists: { topSellerRankTh: c.rankTh, thaiList: c.thaiList },
          image: makeImage("steam", d.header_image) ?? prev?.image ?? null,
          sourceUrl: `https://store.steampowered.com/app/${c.appid}/`,
          checkedAt,
          priceCheckedAt: today,
        },
      });
    } catch (e) {
      reject.error++;
      console.warn(`appid ${c.appid} (${c.name}): ${(e as Error).message}${prev ? " (old record kept)" : ""}`);
    }
  }

  // Games that were fetched but have no review data at all (not in lists, never had any) keep the old record's reviews.
  const { records, summary } = mergeCatalog<GameRecord>({
    old,
    incoming,
    keyOf: (r) => String(r.appid),
    today,
    removed: removedSet,
    combine: (o, f) => ({ ...o, ...f, reviews: f.reviews.total > 0 ? f.reviews : o.reviews }),
  });

  records.sort((a, b) => {
    const [x, y] = [a.lists.topSellerRankTh, b.lists.topSellerRankTh];
    if (x !== y) return x === null ? 1 : y === null ? -1 : x - y;
    return a.title.localeCompare(b.title);
  });

  console.log(`Passed: ${records.length}`);
  console.log(`Rejected: type=${reject.type} reviews=${reject.reviews} score=${reject.score} adult=${reject.adult} error=${reject.error}`);
  console.log(`Thai interface: ${records.filter((r) => r.thai.interface).length}`);
  console.log(`Thai audio: ${records.filter((r) => r.thai.audio).length}`);
  console.log(`On sale: ${records.filter((r) => r.price && !r.price.free && r.price.discountPercent > 0).length}`);
  for (const r of records) {
    const price = !r.price ? "null" : r.price.free ? "free" : `${r.price.final} THB (-${r.price.discountPercent}%)`;
    console.log(`- ${r.title} | thai=${JSON.stringify(r.thai)} | price=${price} | reviews=${r.reviews.total} ${r.reviews.positivePct}% ${r.reviews.summary} | image=${r.image?.url ?? "null"}`);
  }

  for (const line of mediaSeen) console.log(`media: ${line}`);
  console.log(formatSummary("steam-th", summary));
  if (Number.isFinite(limit) && outIdx < 0) {
    console.log("--limit used without --out: JSON not written.");
    return;
  }
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify(records, null, 2) + "\n");
  console.log(`Wrote ${records.length} games to ${outFile}`);
  const kept: MediaFile = {};
  for (const r of records) if (media[r.slug]) kept[r.slug] = media[r.slug];
  writeFileSync(mediaFile, JSON.stringify(kept, null, 2) + "\n");
  console.log(`Wrote media for ${Object.keys(kept).length} games to ${mediaFile}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
