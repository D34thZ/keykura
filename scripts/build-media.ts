// Prebuild step for the game-page gallery (issue #89). Reads src/data/<store>/media.json (written by the importers), validates every
// URL against the store allowlist and writes:
//   public/media/<slug>.json            -> fetched by the gallery in the browser (static asset: costs the Cloudflare Worker nothing)
//   src/lib/media-index.generated.json  -> { slug: [videos, images, source] }, tiny, tells the server page whether to show the block
// Both are generated (gitignored). MEDIA_FIXTURE=1 also merges tests/fixtures/media.json (used by `npm run check` for the e2e tests only).
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mediaVideo, parseMedia, type MediaFile, type MediaVideo } from "./lib/media.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const STORES = ["nintendo-th", "playstation-th", "psstore-th", "steam-th", "msstore-th"];
const SOURCES = ["nintendo", "psstore", "steam", "msstore"] as const;

function read(path: string): MediaFile {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as MediaFile) : {};
}

const all: MediaFile = {};
for (const s of STORES) Object.assign(all, read(join(ROOT, "src", "data", s, "media.json")));
if (process.env.MEDIA_FIXTURE === "1") Object.assign(all, read(join(ROOT, "tests", "fixtures", "media.json")));

// Official-channel YouTube clips (scripts/import-youtube-trailers.ts): added to games whose store has no video of its own.
type Clip = { youtubeId: string; title?: string; channelName?: string };
const clips = JSON.parse(existsSync(join(ROOT, "src", "data", "youtube-trailers.json")) ? readFileSync(join(ROOT, "src", "data", "youtube-trailers.json"), "utf8") : "{}") as { [slug: string]: Clip[] };
for (const [slug, list] of Object.entries(clips)) {
  const vids = list
    .map((c) => mediaVideo("nintendo", { youtubeId: c.youtubeId, poster: `https://i.ytimg.com/vi/${c.youtubeId}/hqdefault.jpg`, title: c.title, channel: c.channelName }))
    .filter((v): v is MediaVideo => !!v);
  const cur = all[slug];
  if (!vids.length || (cur && cur.items.some((i) => i.type === "video"))) continue;
  const seen = new Set<string>();
  const fresh = vids.filter((v) => v.youtubeId && !seen.has(v.youtubeId) && seen.add(v.youtubeId));
  all[slug] = cur ? { ...cur, items: [...fresh, ...cur.items] } : { source: "nintendo", checkedAt: "", items: fresh };
}

const slugsFile = join(ROOT, "src", "lib", "slugs.generated.json");
const known = existsSync(slugsFile) ? new Set(JSON.parse(readFileSync(slugsFile, "utf8")) as string[]) : null;

const outDir = join(ROOT, "public", "media");
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const index: { [slug: string]: [number, number, number] } = {};
for (const [slug, raw] of Object.entries(all)) {
  if (known && !known.has(slug)) continue;
  const m = parseMedia(raw);
  if (!m) continue;
  const videos = m.items.filter((i) => i.type === "video").length;
  index[slug] = [videos, m.items.length - videos, SOURCES.indexOf(m.source)];
  writeFileSync(join(outDir, `${slug}.json`), JSON.stringify({ source: m.source, items: m.items }));
}
writeFileSync(join(ROOT, "src", "lib", "media-index.generated.json"), JSON.stringify(index));
console.log(`media: ${Object.keys(index).length} games with media${process.env.MEDIA_FIXTURE === "1" ? " (incl. test fixture)" : ""}`);
