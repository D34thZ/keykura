// Screenshots + trailers shown in the game-page gallery (issue #89, AGENTS.md rule 6).
// Only what the official store itself serves: hotlinked from the store CDN (hosts in image-hosts.ts), never copied.
// YouTube only when the store page itself embeds it (we never search YouTube). Erasable syntax only (Node runs it directly).
import { isAllowedMediaUrl, YOUTUBE_ID, type ImageSource } from "./image-hosts.ts";

export const MAX_IMAGES = 10;
export const MAX_VIDEOS = 2;

export type MediaImage = { type: "image"; url: string; thumb: string | null; width: number | null; height: number | null };
export type MediaVideo = {
  type: "video";
  provider: "store" | "youtube";
  src: string | null; // mp4 / webm / HLS (.m3u8) on the store's CDN
  youtubeId: string | null;
  poster: string | null;
  title: string | null;
  /** Official YouTube channel the clip comes from (youtube-trailers.json); null for store videos. Shown as "วิดีโอ: <channel> บน YouTube". */
  channel?: string | null;
};
export type MediaItem = MediaImage | MediaVideo;
export type GameMedia = { items: MediaItem[]; source: ImageSource; checkedAt: string };
export type MediaFile = { [slug: string]: GameMedia };

const dim = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.round(n) : null);
const text = (s: unknown) => (typeof s === "string" && s.trim() ? s.trim().slice(0, 120) : null);

export function mediaImage(source: ImageSource, url: unknown, thumb?: unknown, width?: unknown, height?: unknown): MediaImage | null {
  if (!isAllowedMediaUrl(url, source)) return null;
  return { type: "image", url, thumb: isAllowedMediaUrl(thumb, source) ? thumb : null, width: dim(width), height: dim(height) };
}

/** A store-hosted video (needs `src` on the store's own domain) or a YouTube embed (`youtubeId` as found on the store page). */
export function mediaVideo(source: ImageSource, v: { src?: unknown; youtubeId?: unknown; poster?: unknown; title?: unknown; channel?: unknown }): MediaVideo | null {
  const poster = isAllowedMediaUrl(v.poster, source) ? v.poster : null;
  if (typeof v.youtubeId === "string" && YOUTUBE_ID.test(v.youtubeId)) {
    return { type: "video", provider: "youtube", src: null, youtubeId: v.youtubeId, poster, title: text(v.title), ...(text(v.channel) ? { channel: text(v.channel) } : {}) };
  }
  if (!isAllowedMediaUrl(v.src, source) || !/\.(mp4|webm|m3u8)(\?|$)/i.test(v.src)) return null;
  return { type: "video", provider: "store", src: v.src, youtubeId: null, poster, title: text(v.title) };
}

/** Videos first, then images; capped. Null when nothing valid is left. */
export function buildMedia(source: ImageSource, checkedAt: string, videos: (MediaVideo | null)[], images: (MediaImage | null)[]): GameMedia | null {
  const v = videos.filter((x): x is MediaVideo => !!x).slice(0, MAX_VIDEOS);
  const i = images.filter((x): x is MediaImage => !!x).filter((x, n, a) => a.findIndex((y) => y.url === x.url) === n).slice(0, MAX_IMAGES);
  return v.length + i.length ? { items: [...v, ...i], source, checkedAt } : null;
}

/** Validates unknown JSON; anything off the allowlist is dropped. Used by the build step and the tests. */
export function parseMedia(raw: unknown): GameMedia | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as { items?: unknown; source?: unknown; checkedAt?: unknown };
  const source = o.source as ImageSource;
  if (!["nintendo", "psstore", "steam", "msstore"].includes(source) || !Array.isArray(o.items)) return null;
  const items = (o.items as Record<string, unknown>[]).map((it) =>
    it?.type === "video" ? mediaVideo(source, it) : it?.type === "image" ? mediaImage(source, it.url, it.thumb, it.width, it.height) : null,
  );
  return buildMedia(source, typeof o.checkedAt === "string" ? o.checkedAt : "", items.filter((x) => x?.type === "video") as MediaVideo[], items.filter((x) => x?.type === "image") as MediaImage[]);
}

/** Merge rule (#83 "keep"): a new fetch replaces the old media; when nothing could be fetched the old media stays. */
export function mergeMedia(old: MediaFile, slug: string, fresh: GameMedia | null | undefined): void {
  if (fresh) old[slug] = fresh;
}
