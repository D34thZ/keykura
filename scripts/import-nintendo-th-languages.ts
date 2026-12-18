// Reads the supported-language list of Switch 2 games from Nintendo Thailand's own catalogue
// (https://search.nintendo.jp/nintendo_soft_th/search.json, field `lang`; the same data nintendo.com/th
// renders as "Supported Languages" on game pages). Writes src/data/nintendo-th/languages.json.
// Run: npm run import:nintendo-th-languages [-- --limit N] [--only slug1,slug2]
//
// Matching: Switch 2 base game (hard 05_BEE, sctg dl_soft, id === nsuid), catalogue title equal to ours after
// normalizeName. 0 hits -> not-found, >1 -> ambiguous. Nothing is guessed from the title.
// The catalogue gives one list of language codes with no text/voice split, so thai.text / thai.voice stay null;
// thai.any is true only when "th" is listed, false when a list exists without "th", null when no list.
// With --limit/--only the run is merged into the existing file by slug.
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SEARCH, UA, DELAY_MS, bangkokDate, getJson, normalizeName, sleep } from "./lib/eshop-th.ts";

type Status = "ok" | "no-language-data" | "not-found" | "ambiguous" | "error";
type Rec = {
  slug: string;
  nsuid: string | null;
  languages: string[] | null;
  thai: { any: boolean | null; text: boolean | null; voice: boolean | null };
  languagesRaw: string | null;
  status: Status;
  note: string | null;
  sourceUrl: string;
  checkedAt: string;
};
type Game = { slug: string; title: string; bundle?: boolean };
type Item = { id: string; nsuid: string | null; title: string; hard?: string; sctg?: string | null; lang?: string[] | null };

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "src", "data", "nintendo-th");
const OUT_FILE = join(DIR, "languages.json");
const SOURCES = ["switch2-games.json", "switch2-editions.json"];

function arg(name: string): string | null {
  const i = process.argv.indexOf(name);
  return i >= 0 ? (process.argv[i + 1] ?? "") : null;
}

async function lookup(g: Game, checkedAt: string): Promise<Rec> {
  const sourceUrl = `${SEARCH}?q=${encodeURIComponent(g.title)}&limit=100`;
  const rec: Rec = { slug: g.slug, nsuid: null, languages: null, thai: { any: null, text: null, voice: null }, languagesRaw: null, status: "not-found", note: null, sourceUrl, checkedAt };
  if (g.bundle) {
    rec.note = "ชุดรวม/bundle ไม่มีหน้าเกมเดี่ยวในแคตตาล็อก";
    return rec;
  }
  try {
    const d = await getJson<{ result: { items: Item[] } }>(sourceUrl);
    const want = normalizeName(g.title);
    const hits = d.result.items.filter(
      (it) => it.nsuid && it.id === it.nsuid && it.hard === "05_BEE" && it.sctg === "dl_soft" && !/upgrade\s*pack|\bdemo\b|trial|bundle/i.test(it.title) && normalizeName(it.title) === want,
    );
    if (hits.length === 0) {
      rec.note = "ไม่พบเกม Switch 2 ชื่อตรงกันในแคตตาล็อก";
      return rec;
    }
    if (hits.length > 1) {
      rec.status = "ambiguous";
      rec.note = `พบชื่อตรงกัน ${hits.length} รายการ (${hits.map((h) => h.nsuid).join(", ")}) ไม่จับคู่`;
      return rec;
    }
    const hit = hits[0];
    rec.nsuid = hit.nsuid;
    if (!hit.lang || hit.lang.length === 0) {
      rec.status = "no-language-data";
      rec.note = "แคตตาล็อกไม่มีรายการภาษาของเกมนี้";
      return rec;
    }
    rec.status = "ok";
    rec.languages = hit.lang;
    rec.languagesRaw = hit.lang.join(",");
    rec.thai.any = hit.lang.includes("th");
    rec.note = "แหล่งไม่แยกข้อความ/เสียง";
  } catch (err) {
    rec.status = "error";
    rec.note = `ค้นแคตตาล็อกไม่สำเร็จ (${(err as Error).message})`;
  }
  return rec;
}

async function main() {
  const limitArg = arg("--limit");
  const limit = limitArg === null ? Infinity : Number(limitArg);
  if (!(limit > 0)) throw new Error("--limit needs a positive number");
  const onlyArg = arg("--only");
  const only = onlyArg === null ? null : new Set(onlyArg.split(",").filter(Boolean));
  if (only && !only.size) throw new Error("--only needs slug1,slug2");

  let games: Game[] = SOURCES.flatMap((f) => JSON.parse(readFileSync(join(DIR, f), "utf8")) as Game[]);
  if (only) {
    const missing = [...only].filter((s) => !games.some((g) => g.slug === s));
    if (missing.length) throw new Error(`unknown slug: ${missing.join(", ")}`);
    games = games.filter((g) => only.has(g.slug));
  }
  games = games.slice(0, limit);

  const checkedAt = bangkokDate();
  const recs: Rec[] = [];
  for (let i = 0; i < games.length; i++) {
    if (i) await sleep(DELAY_MS);
    recs.push(await lookup(games[i], checkedAt));
  }

  const partial = !!only || limit !== Infinity;
  let out = recs;
  if (partial && existsSync(OUT_FILE)) {
    const prev = JSON.parse(readFileSync(OUT_FILE, "utf8")) as Rec[];
    const fresh = new Map(recs.map((r) => [r.slug, r]));
    out = [...prev.map((p) => fresh.get(p.slug) ?? p), ...recs.filter((r) => !prev.some((p) => p.slug === r.slug))];
  }
  mkdirSync(DIR, { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(out, null, 2) + "\n");

  const by = (s: Status) => recs.filter((r) => r.status === s).length;
  console.log(`checked ${recs.length}: ok ${by("ok")}, no-language-data ${by("no-language-data")}, not-found ${by("not-found")}, ambiguous ${by("ambiguous")}, error ${by("error")} (UA ${UA})`);
  console.log("slug\tnsuid\tthai.any\tlanguages\tstatus");
  for (const r of recs) console.log([r.slug, r.nsuid ?? "-", String(r.thai.any), r.languagesRaw ?? "-", r.status + (r.status === "ok" ? "" : ` (${r.note})`)].join("\t"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
