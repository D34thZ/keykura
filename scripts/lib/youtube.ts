// Official-channel YouTube trailers (issue #91). Pure matching + a tiny YouTube Data API v3 client.
// Quota-friendly and fake-proof: we NEVER call search.list. We list the uploads playlist of each channel in
// src/data/youtube-channels.json (channels.list 1 unit, playlistItems.list 1 unit / 50 clips, videos.list 1 unit / 50 clips)
// and match game names locally. Erasable syntax only (Node runs it directly).
import { YOUTUBE_ID } from "./image-hosts.ts";

// channelId, or forUsername (legacy youtube.com/<user> link as printed on the official site) resolved via channels.list
// officialSite (no channelId): the channel is discovered at run time from the links on that official site (scripts/lib/youtube-discover.ts)
export type Channel = { channelId: string; forUsername?: string; forHandle?: string; officialSite?: string; name: string; owner: "Nintendo" | "publisher"; verifiedBy?: string };
export type Clip = { youtubeId: string; title: string; channelId: string; channelName: string; publishedAt: string; durationSec: number | null; live?: boolean };
export type MatchedBy = "switch2-trailer" | "launch-trailer" | "trailer" | "gameplay";
export type Picked = { youtubeId: string; title: string; channelId: string; channelName: string; publishedAt: string; durationSec: number | null; matchedBy: MatchedBy };

export const MIN_SEC = 60; // below this: Shorts
export const MAX_SEC = 15 * 60;
export const MAX_PER_GAME = 2;

/** Lower-case, no ™®©, punctuation -> single spaces (Thai letters kept). `Pokémon™` -> `pokemon`. */
export function normalize(s: string): string {
  return s
    .replace(/[™®©]/g, "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const ROMAN = /^(ii|iii|iv|v|vi|vii|viii|ix|x)$/;
const EXCLUDE = /\b(dlc|soundtrack|ost|original sound|expansion|season pass|booster course|music video|reaction|review|unboxing|walkthrough|let s play|montage|tutorial|guide|podcast|interview|developer diary|behind the scenes|making of|wallpaper|theme song|karaoke)\b/;
const SWITCH2 = /\bswitch 2\b/;
const SWITCH = /\bswitch\b/;
const TRAILER = /\b(trailer|teaser|announcement|reveal)\b/;
const LAUNCH = /\b(launch|overview|release date|out now|available now|story)\b/;
const GAMEPLAY = /\b(gameplay|game play|demo)\b/;

/** True when `phrase` (normalised) occurs in `text` as whole words and is not the start of a longer name ("mario kart" vs "mario kart 8"). */
export function hasPhrase(text: string, phrase: string): boolean {
  if (phrase.length < 4) return false;
  const t = ` ${text} `;
  let from = 0;
  for (;;) {
    const at = t.indexOf(` ${phrase} `, from);
    if (at < 0) return false;
    const next = t.slice(at + phrase.length + 2).split(" ")[0] ?? "";
    if (!(/^\d+$/.test(next) || ROMAN.test(next))) return true;
    from = at + 1;
  }
}

/** How a clip title matches a game, or null (wrong game, DLC/soundtrack/commentary, or no trailer/Switch hint). */
export function matchTitle(gameTitle: string, clipTitle: string): MatchedBy | null {
  const g = normalize(gameTitle);
  const c = normalize(clipTitle);
  if (!g || !hasPhrase(c, g) || EXCLUDE.test(c)) return null;
  const sw2 = SWITCH2.test(c);
  const hint = sw2 || SWITCH.test(c) || TRAILER.test(c) || LAUNCH.test(c) || GAMEPLAY.test(c);
  if (!hint) return null;
  if (sw2 && (TRAILER.test(c) || /\bedition\b/.test(c))) return "switch2-trailer";
  if (LAUNCH.test(c) && TRAILER.test(c)) return "launch-trailer";
  if (GAMEPLAY.test(c) && !TRAILER.test(c)) return "gameplay";
  return "trailer"; // trailer / Switch hint without a better label
}
const RANK: Record<MatchedBy, number> = { "switch2-trailer": 0, "launch-trailer": 1, trailer: 2, gameplay: 3 };

/** Clip usable as a trailer: not live, 60 s .. 15 min (unknown length is kept - videos.list may be unavailable). */
export function clipLengthOk(c: Pick<Clip, "durationSec" | "live">): boolean {
  return !c.live && (c.durationSec === null || (c.durationSec >= MIN_SEC && c.durationSec <= MAX_SEC));
}

/**
 * clips + games -> up to MAX_PER_GAME clips per slug (order: Switch 2 trailer, launch/overview trailer, trailer, gameplay; newest first).
 * A clip goes to the LONGEST matching game name only ("Mario Kart World" never lands on a game called "Mario Kart").
 */
export function pickClips(games: { slug: string; title: string }[], clips: Clip[]): { [slug: string]: Picked[] } {
  const norm = games.map((g) => ({ ...g, n: normalize(g.title) }));
  const found: { [slug: string]: Picked[] } = {};
  for (const c of clips) {
    if (!YOUTUBE_ID.test(c.youtubeId) || !clipLengthOk(c)) continue;
    const hits = norm.filter((g) => matchTitle(g.title, c.title));
    const best = hits.filter((g) => !hits.some((o) => o !== g && o.n.length > g.n.length && o.n.includes(g.n)));
    for (const g of best) {
      const matchedBy = matchTitle(g.title, c.title)!;
      (found[g.slug] ??= []).push({ youtubeId: c.youtubeId, title: c.title, channelId: c.channelId, channelName: c.channelName, publishedAt: c.publishedAt, durationSec: c.durationSec, matchedBy });
    }
  }
  for (const slug of Object.keys(found)) {
    const seen = new Set<string>();
    found[slug] = found[slug]
      .filter((p) => !seen.has(p.youtubeId) && seen.add(p.youtubeId))
      .sort((a, b) => RANK[a.matchedBy] - RANK[b.matchedBy] || b.publishedAt.localeCompare(a.publishedAt))
      .slice(0, MAX_PER_GAME);
  }
  return found;
}

/** ISO-8601 duration (PT1H2M3S) -> seconds; live streams report P0D -> 0. */
export function isoSeconds(d: unknown): number | null {
  if (typeof d !== "string") return null;
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(d);
  return m ? Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0) : null;
}

// ---- API client (fetch injected so tests use fixtures) ----
export type GetJson = (endpoint: string, params: Record<string, string>) => Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Real client: the key lives only in the request URL and is never logged (errors carry the endpoint + status only). */
export function apiClient(key: string, fetchFn: typeof fetch = fetch): GetJson {
  return async (endpoint, params) => {
    const url = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    url.searchParams.set("key", key);
    const res = await fetchFn(url);
    if (!res.ok) throw new Error(`YouTube API ${endpoint} -> HTTP ${res.status}`);
    return res.json();
  };
}

export type Quota = { units: number };

/** Clips of every channel's uploads playlist (newest first), `pages` x 50 per channel; lengths filled from videos.list (batch 50). */
export async function fetchChannelClips(get: GetJson, channels: Channel[], pages: number, quota: Quota = { units: 0 }): Promise<Clip[]> {
  const clips: Clip[] = [];
  const uploads = new Map<string, string>();
  // resolve legacy usernames (e.g. youtube.com/nintendo linked from nintendo.com/us) to channel ids
  channels = await Promise.all(
    channels.map(async (c) => {
      if (c.channelId || (!c.forUsername && !c.forHandle)) return c;
      const q: Record<string, string> = c.forHandle ? { part: "id", forHandle: c.forHandle } : { part: "id", forUsername: c.forUsername! };
      const r = await get("channels", q);
      quota.units += 1;
      const id = r.items?.[0]?.id;
      if (typeof id !== "string") console.warn(`  channel ${c.name}: ${c.forHandle ?? c.forUsername} not found (skipped)`);
      else console.log(`  channel ${c.name}: ${c.forHandle ?? c.forUsername} -> ${id}`);
      return { ...c, channelId: typeof id === "string" ? id : "" };
    }),
  );
  // the same channel listed twice (e.g. a username and a handle) is scanned once
  channels = channels.filter((c, i, all) => c.channelId && all.findIndex((o) => o.channelId === c.channelId) === i);
  for (let i = 0; i < channels.length; i += 50) {
    const batch = channels.slice(i, i + 50);
    const r = await get("channels", { part: "contentDetails", id: batch.map((c) => c.channelId).join(","), maxResults: "50" });
    quota.units += 1;
    for (const it of r.items ?? []) {
      const up = it?.contentDetails?.relatedPlaylists?.uploads;
      if (typeof it.id === "string" && typeof up === "string") uploads.set(it.id, up);
    }
  }
  for (const ch of channels) {
    const playlistId = uploads.get(ch.channelId);
    if (!playlistId) {
      console.warn(`  channel ${ch.name}: no uploads playlist (skipped)`);
      continue;
    }
    let pageToken: string | undefined;
    for (let p = 0; p < pages; p++) {
      const r = await get("playlistItems", { part: "snippet,contentDetails", playlistId, maxResults: "50", ...(pageToken ? { pageToken } : {}) });
      quota.units += 1;
      for (const it of r.items ?? []) {
        const id = it?.contentDetails?.videoId ?? it?.snippet?.resourceId?.videoId;
        const title = it?.snippet?.title;
        if (typeof id !== "string" || typeof title !== "string" || title === "Private video" || title === "Deleted video") continue;
        clips.push({ youtubeId: id, title, channelId: ch.channelId, channelName: ch.name, publishedAt: String(it.contentDetails?.videoPublishedAt ?? it.snippet?.publishedAt ?? ""), durationSec: null });
      }
      pageToken = r.nextPageToken;
      if (!pageToken) break;
    }
  }
  return clips;
}

/** Fills durationSec / live for the given clips (videos.list, 1 unit per 50). Clips the API does not return are dropped (private/removed). */
export async function addDurations(get: GetJson, clips: Clip[], quota: Quota = { units: 0 }): Promise<Clip[]> {
  const info = new Map<string, { sec: number | null; live: boolean }>();
  for (let i = 0; i < clips.length; i += 50) {
    const r = await get("videos", { part: "contentDetails,snippet", id: clips.slice(i, i + 50).map((c) => c.youtubeId).join(","), maxResults: "50" });
    quota.units += 1;
    for (const v of r.items ?? []) {
      const sec = isoSeconds(v?.contentDetails?.duration);
      info.set(v.id, { sec, live: (v?.snippet?.liveBroadcastContent ?? "none") !== "none" || sec === 0 });
    }
  }
  return clips.filter((c) => info.has(c.youtubeId)).map((c) => ({ ...c, durationSec: info.get(c.youtubeId)!.sec, live: info.get(c.youtubeId)!.live }));
}
