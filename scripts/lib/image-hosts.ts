// Cover images are hotlinked from the official store's own CDN only (AGENTS.md rule 6, owner decision 17 Dec 2026).
// This file is imported by the importers (scripts/*) and by the UI (src/lib/cover.ts) so the allowlist lives in one place.
// Keep it dependency-free and erasable-syntax only (Node runs it directly).

export type ImageSource = "nintendo" | "psstore" | "steam" | "msstore";
export type GameImage = { url: string; width: number | null; height: number | null; source: ImageSource };

/** Hostnames (exact match) the store itself serves its images from. Anything else is rejected. */
export const IMAGE_HOSTS: Record<ImageSource, readonly string[]> = {
  nintendo: ["img-eshop.cdn.nintendo.net"],
  psstore: ["image.api.playstation.com"],
  steam: ["shared.akamai.steamstatic.com", "shared.fastly.steamstatic.com", "cdn.cloudflare.steamstatic.com", "cdn.akamai.steamstatic.com"],
  msstore: ["store-images.s-microsoft.com"],
};

/** Credit line text, shown on every image: "ภาพ: <store>". */
export const IMAGE_CREDIT: Record<ImageSource, { th: string; en: string }> = {
  nintendo: { th: "Nintendo eShop", en: "Nintendo eShop" },
  psstore: { th: "PlayStation Store", en: "PlayStation Store" },
  steam: { th: "Steam", en: "Steam" },
  msstore: { th: "Microsoft Store", en: "Microsoft Store" },
};

/** Every allowed host, e.g. for a Content-Security-Policy `img-src`. */
export const ALL_IMAGE_HOSTS: string[] = Object.values(IMAGE_HOSTS).flat();

/** True only for an https URL on the given source's own domain (no credentials, default port). */
export function isAllowedImageUrl(url: unknown, source: ImageSource): url is string {
  if (typeof url !== "string") return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  return u.protocol === "https:" && !u.username && !u.password && u.port === "" && IMAGE_HOSTS[source]?.includes(u.hostname) === true;
}

const dim = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.round(n) : null);

/** Builds a `GameImage` or null when the URL is not https on the store's own domain. */
export function makeImage(source: ImageSource, url: unknown, width?: unknown, height?: unknown): GameImage | null {
  if (!isAllowedImageUrl(url, source)) return null;
  return { url, width: dim(width), height: dim(height), source };
}

/** Validates an unknown value (e.g. read from JSON) as a `GameImage`; anything off-list becomes null. */
export function parseImage(v: unknown): GameImage | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  return typeof o.source === "string" && o.source in IMAGE_HOSTS ? makeImage(o.source as ImageSource, o.url, o.width, o.height) : null;
}

/** For the slim /games index, which stores only the URL: the source follows from the (allowlisted) host. */
export function imageFromUrl(url: unknown): GameImage | null {
  for (const source of Object.keys(IMAGE_HOSTS) as ImageSource[]) {
    const img = makeImage(source, url);
    if (img) return img;
  }
  return null;
}
