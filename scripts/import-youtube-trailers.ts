// Official-channel YouTube trailers -> src/data/youtube-trailers.json (issue #91).
// Run: YOUTUBE_API_KEY=... npm run import:youtube-trailers [-- --pages N] [-- --out PATH]
// Uploads playlists of the channels in src/data/youtube-channels.json are read. Optional `--search [units]` (default 2500 = 25 calls) adds search.list INSIDE one listed channel (its `publishers` entry), only for games still without a clip. No key -> exits 0, writes nothing.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeFetchHtml, resolveOfficialSites } from "./lib/youtube-discover.ts";
import { addDurations, apiClient, channelForPublisher, DEFAULT_SEARCH_BUDGET, fetchChannelClips, pickClips, searchChannelClips, SEARCH_COST, type Channel, type Clip, type Picked } from "./lib/youtube.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (n: string) => {
  const i = process.argv.indexOf(n);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    console.log("YOUTUBE_API_KEY is not set - nothing to do (no file written).");
    return;
  }
  const outFile = arg("--out") ?? join(ROOT, "src", "data", "youtube-trailers.json");
  const pages = arg("--pages") ? Number(arg("--pages")) : 30; // 30 x 50 = newest 1,500 uploads per channel (~1 quota unit per 50)
  if (!(pages > 0)) throw new Error("--pages needs a positive number");
  const configured = JSON.parse(readFileSync(join(ROOT, "src", "data", "youtube-channels.json"), "utf8")) as Channel[];
  const read = (f: string) => JSON.parse(readFileSync(join(ROOT, "src", "data", ...f.split("/")), "utf8")) as { slug: string; title?: string; publisher?: string }[];
  const games = [...read("nintendo-th/switch2-games.json"), ...read("eshop-th/games.json")].filter((g): g is { slug: string; title: string; publisher?: string } => !!g.title);
  const uniq = [...new Map(games.map((g) => [g.slug, g])).values()];

  const quota = { units: 0 };
  const get = apiClient(key);
  // entries with only an officialSite: channel is read from that site's raw HTML on every run (nothing is written back to the JSON)
  const { fetchHtml, close } = makeFetchHtml();
  const channels = await resolveOfficialSites(get, fetchHtml, configured, quota).finally(close);
  const all = await fetchChannelClips(get, channels, pages, quota);
  // lengths only for clips whose title already matches some game (keeps videos.list to a few calls)
  const prelim = pickClips(uniq, all.map((c) => ({ ...c, durationSec: null })));
  const ids = new Set(Object.values(prelim).flatMap((l) => l.map((p) => p.youtubeId)));
  const timed = await addDurations(get, all.filter((c) => ids.has(c.youtubeId)), quota);
  let found = pickClips(uniq, timed);

  // Optional: search.list (100 units) per game that still has no clip (also none stored from earlier runs), only in its publisher's listed channel, within the budget.
  const searchIdx = process.argv.indexOf("--search");
  if (searchIdx >= 0) {
    const next = process.argv[searchIdx + 1];
    const budget = next && /^\d+$/.test(next) ? Number(next) : DEFAULT_SEARCH_BUDGET;
    const stored: { [slug: string]: Picked[] } = existsSync(outFile) ? JSON.parse(readFileSync(outFile, "utf8")) : {};
    const names = new Map(all.map((c) => [c.channelId, c.channelName]));
    const cands: Clip[] = [];
    let spent = 0;
    for (const g of uniq) {
      if (found[g.slug] || stored[g.slug]?.length) continue;
      const channelId = channelForPublisher(channels, g.publisher);
      if (!channelId) continue;
      if (spent + SEARCH_COST > budget) break;
      spent += SEARCH_COST;
      cands.push(...(await searchChannelClips(get, { channelId, name: names.get(channelId) ?? channelId }, g.title, quota)));
    }
    const fresh = [...new Map(cands.map((c) => [c.youtubeId, c])).values()].filter((c) => !all.some((a) => a.youtubeId === c.youtubeId));
    found = pickClips(uniq, [...timed, ...(await addDurations(get, fresh, quota))]);
    console.log(`search.list: ${spent / SEARCH_COST} calls, ${fresh.length} new candidates`);
  }

  const out: { [slug: string]: Picked[] } = existsSync(outFile) ? JSON.parse(readFileSync(outFile, "utf8")) : {};
  for (const [slug, list] of Object.entries(found)) out[slug] = list; // no new match -> old entry stays
  writeFileSync(outFile, JSON.stringify(out, null, 2) + "\n");

  const got = Object.keys(found);
  console.log(`channels: ${channels.filter((c) => c.channelId || c.forUsername).length}, clips scanned: ${all.length}`);
  console.log(`games with clips: ${got.length}, without: ${uniq.length - got.length}`);
  console.log(`approx. API quota used: ${quota.units} units (daily default 10,000)`);
}

main().catch((e) => {
  console.error((e as Error).message); // never print request URLs (they carry the key)
  process.exit(1);
});
