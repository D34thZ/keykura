// Copies PC game facts from Steam's public store endpoints (Thailand store, cc=th) into JSON.
// Run: npm run import:steam-th [-- --limit N]   (plain fetch, no browser needed)
// Candidates = list A (top sellers in TH, top 300) ∪ list B (top sellers that support Thai, top 500).
// Only what the API states is stored; missing = null. Prices are never converted (non-THB -> null).
// --limit N fetches details for only the first N appids (for tests) and fetches fewer search pages.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// ---- Selection rules (owner: big games people like, no heavily criticised games) ----
const LIST_A_SIZE = 300; // top sellers in Thailand
const LIST_B_SIZE = 500; // top sellers that support Thai
const REQUIRED_TYPE = "game"; // drops DLC, soundtrack, demo, ...
const MIN_REVIEWS = 10_000;
const MIN_POSITIVE_RATIO = 0.8;
const ADULT_DESCRIPTOR_IDS = [3, 4]; // Steam content descriptors 3 and 4 = adult sexual content; excluded per owner

type Price =
  | { free: true }
  | { free: false; currency: "THB"; initial: number; final: number; discountPercent: number };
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
  price: Price | null;
  reviews: { total: number; positivePct: number; summary: string };
  lists: { topSellerRankTh: number | null; thaiList: boolean };
  sourceUrl: string;
  checkedAt: string;
};
type Candidate = { appid: number; rankA: number | null; inB: boolean };
type Details = {
  type?: string;
  name?: string;
  developers?: string[];
  publishers?: string[];
  release_date?: { coming_soon?: boolean; date?: string };
  supported_languages?: string;
  price_overview?: { currency?: string; initial?: number; final?: number; discount_percent?: number };
  is_free?: boolean;
  content_descriptors?: { ids?: number[] };
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_FILE = join(ROOT, "src", "data", "steam-th", "pc-games.json");
const SEARCH_URL = "https://store.steampowered.com/search/results/";
const DELAY_MS = 1600; // >= 1.5 seconds between requests
const RETRY_WAIT_MS = 60_000;
const MAX_RETRIES = 3;
const PAGE_SIZE = 50;
const UA = "Keykura-importer/1.0 (+https://github.com/D34thZ/keykura; Thai game-info site)";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let lastRequestAt = 0;
// One request at a time, always >= DELAY_MS after the previous one. On 429 wait 60 s, up to 3 retries.
async function getJson<T>(url: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const wait = lastRequestAt + DELAY_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequestAt = Date.now();
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, redirect: "manual" });
    if (res.status === 429 && attempt < MAX_RETRIES) {
      console.warn(`429 from Steam, waiting ${RETRY_WAIT_MS / 1000}s (retry ${attempt + 1}/${MAX_RETRIES})`);
      await sleep(RETRY_WAIT_MS);
      continue;
    }
    if (res.status >= 300 && res.status < 400) {
      throw new Error(`HTTP ${res.status} redirect to ${res.headers.get("location")} for ${url} (endpoint not serving JSON)`);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return (await res.json()) as T;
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

function takenSlugs(): Set<string> {
  const out = new Set<string>();
  for (const d of ["nintendo-th", "playstation-th"]) {
    const dir = join(ROOT, "src", "data", d);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      for (const r of JSON.parse(readFileSync(join(dir, f), "utf8")) as { slug: string }[]) out.add(r.slug);
    }
  }
  return out;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// "Aug 21, 2012" or "21 Aug, 2012" -> "2012-08-21". Anything else ("Q4 2026", "Coming soon", "2012") -> null.
function parseDate(text: string | null): string | null {
  if (!text) return null;
  const t = text.trim();
  let m = t.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  let mon: string | undefined, day: string | undefined, year: string | undefined;
  if (m) [, mon, day, year] = m;
  else if ((m = t.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/))) [, day, mon, year] = m;
  if (!mon || !day || !year) return null;
  const mi = MONTHS.indexOf(mon.slice(0, 3).toLowerCase());
  const d = Number(day);
  if (mi < 0 || d < 1 || d > 31) return null;
  return `${year}-${String(mi + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function stripHtml(s: string): string {
  return s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .trim();
}

// supported_languages: "English<strong>*</strong>, Thai<strong>*</strong><br><strong>*</strong>languages with full audio support"
// "Thai" in the list = interface; "Thai*" (star = full audio) = audio too.
function parseThai(raw: string): { interface: boolean; audio: boolean } {
  const list = stripHtml(raw).split("\n")[0] ?? "";
  for (const part of list.split(",")) {
    const m = part.trim().match(/^Thai(\*?)$/i);
    if (m) return { interface: true, audio: m[1] === "*" };
  }
  return { interface: false, audio: false };
}

function parsePrice(d: Details): Price | null {
  if (d.is_free) return { free: true };
  const p = d.price_overview;
  if (!p || p.currency !== "THB") return null; // never convert currencies
  if (typeof p.initial !== "number" || typeof p.final !== "number") return null;
  return {
    free: false,
    currency: "THB",
    initial: p.initial / 100,
    final: p.final / 100,
    discountPercent: p.discount_percent ?? 0,
  };
}

// Search JSON normally has `items: [{ name, logo }]` with `/apps/<appid>/` in logo;
// some responses only carry `results_html` with data-ds-appid. Handle both.
type SearchResponse = { items?: { name?: string; logo?: string }[]; results_html?: string; total_count?: number };
function appidsFromSearch(r: SearchResponse): number[] {
  const ids: number[] = [];
  for (const it of r.items ?? []) {
    const m = it.logo?.match(/\/(?:apps|app)\/(\d+)\//);
    if (m) ids.push(Number(m[1]));
  }
  if (ids.length === 0 && r.results_html) {
    for (const m of r.results_html.matchAll(/data-ds-appid="(\d+)"/g)) ids.push(Number(m[1]));
  }
  return ids;
}

async function fetchList(thaiOnly: boolean, size: number): Promise<number[]> {
  const ids: number[] = [];
  for (let start = 0; ids.length < size; start += PAGE_SIZE) {
    const url =
      `${SEARCH_URL}?filter=topsellers&cc=th&category1=998${thaiOnly ? "&supportedlang=thai" : ""}` +
      `&json=1&start=${start}&count=${PAGE_SIZE}`;
    const page = appidsFromSearch(await getJson<SearchResponse>(url));
    if (page.length === 0) break;
    for (const id of page) if (!ids.includes(id)) ids.push(id);
  }
  return ids.slice(0, size);
}

type Fail = "type" | "reviews" | "score" | "adult" | "error";

async function main() {
  const li = process.argv.indexOf("--limit");
  const limit = li >= 0 ? Number(process.argv[li + 1]) : Infinity;
  if (!(limit > 0)) throw new Error("--limit needs a positive number");
  const checkedAt = new Date().toISOString().slice(0, 10);

  // With --limit only the first search page(s) are needed.
  const listA = await fetchList(false, Math.min(LIST_A_SIZE, limit));
  const listB = await fetchList(true, Math.min(LIST_B_SIZE, limit));
  const cands = new Map<number, Candidate>();
  listA.forEach((appid, i) => cands.set(appid, { appid, rankA: i + 1, inB: false }));
  for (const appid of listB) {
    const c = cands.get(appid);
    if (c) c.inB = true;
    else cands.set(appid, { appid, rankA: null, inB: true });
  }
  console.log(`candidates: A=${listA.length} B=${listB.length} union=${cands.size}`);

  const todo = [...cands.values()].slice(0, limit);
  const fails: Record<Fail, number> = { type: 0, reviews: 0, score: 0, adult: 0, error: 0 };
  const records: Omit<GameRecord, "slug">[] = [];

  for (const [i, c] of todo.entries()) {
    const { appid } = c;
    try {
      const det = await getJson<Record<string, { success: boolean; data?: Details }>>(
        `https://store.steampowered.com/api/appdetails?appids=${appid}&cc=th&l=english`,
      );
      const d = det[String(appid)];
      if (!d?.success || !d.data) throw new Error("appdetails: no data");
      const data = d.data;
      if (data.type !== REQUIRED_TYPE) {
        fails.type++;
        continue;
      }
      if ((data.content_descriptors?.ids ?? []).some((id) => ADULT_DESCRIPTOR_IDS.includes(id))) {
        fails.adult++;
        continue;
      }
      const rev = await getJson<{
        query_summary?: { total_reviews?: number; total_positive?: number; review_score_desc?: string };
      }>(
        `https://store.steampowered.com/appreviews/${appid}?json=1&language=all&purchase_type=all&num_per_page=0&filter=all`,
      );
      const q = rev.query_summary;
      const total = q?.total_reviews ?? 0;
      const positive = q?.total_positive ?? 0;
      if (!q || total < MIN_REVIEWS) {
        fails.reviews++;
        continue;
      }
      if (positive / total < MIN_POSITIVE_RATIO) {
        fails.score++;
        continue;
      }
      const rawDate = data.release_date?.date?.trim() || null;
      const languagesRaw = stripHtml(data.supported_languages ?? "");
      records.push({
        appid,
        title: (data.name ?? "").replace(/\s+/g, " ").trim(),
        developers: data.developers ?? [],
        publishers: data.publishers ?? [],
        releaseDate: parseDate(rawDate),
        releaseDateRaw: rawDate,
        thai: parseThai(data.supported_languages ?? ""),
        languagesRaw,
        price: parsePrice(data),
        reviews: {
          total,
          positivePct: Math.round((positive / total) * 1000) / 10,
          summary: q.review_score_desc ?? "",
        },
        lists: { topSellerRankTh: c.rankA, thaiList: c.inB },
        sourceUrl: `https://store.steampowered.com/app/${appid}/`,
        checkedAt,
      });
    } catch (e) {
      fails.error++;
      console.warn(`skip appid ${appid}: ${(e as Error).message}`);
    }
    if ((i + 1) % 25 === 0) console.log(`  ${i + 1}/${todo.length}`);
  }

  const taken = takenSlugs();
  const used = new Set<string>();
  const out: GameRecord[] = records
    .filter((r) => r.title)
    .sort((a, b) => {
      const ra = a.lists.topSellerRankTh;
      const rb = b.lists.topSellerRankTh;
      if (ra !== rb) return ra === null ? 1 : rb === null ? -1 : ra - rb;
      return a.title.localeCompare(b.title) || a.appid - b.appid;
    })
    .map((r) => {
      const base = slugify(r.title);
      let slug = taken.has(base) ? `${base}-pc` : base;
      if (used.has(slug)) {
        slug = `${base}-pc-2`;
        for (let n = 3; used.has(slug); n++) slug = `${base}-pc-${n}`;
      }
      used.add(slug);
      return { slug, ...r };
    });

  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(out, null, 2) + "\n");
  const onSale = out.filter((r) => r.price && !r.price.free && r.price.discountPercent > 0).length;
  console.log(
    `candidates A/B/union: ${listA.length}/${listB.length}/${cands.size} (details fetched: ${todo.length})\n` +
      `passed: ${out.length}\n` +
      `rejected: type=${fails.type} reviews<${MIN_REVIEWS}=${fails.reviews} score<${MIN_POSITIVE_RATIO * 100}%=${fails.score} adult=${fails.adult} error=${fails.error}\n` +
      `Thai interface: ${out.filter((r) => r.thai.interface).length}\n` +
      `Thai audio: ${out.filter((r) => r.thai.audio).length}\n` +
      `on sale now: ${onSale}`,
  );
  for (const r of out) {
    const p = r.price ? (r.price.free ? "free" : `${r.price.final} THB (-${r.price.discountPercent}%)`) : "null";
    console.log(
      `- ${r.title} | thai ui=${r.thai.interface} audio=${r.thai.audio} | ${p} | ${r.reviews.total} reviews, ${r.reviews.positivePct}% (${r.reviews.summary})`,
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
