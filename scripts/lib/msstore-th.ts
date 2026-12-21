// Pure parsing helpers for the Microsoft Store Thailand importer (import-msstore-th). No network here, so they can be unit-tested.
// The product page (microsoft.com/en-th/p/<slug>/<id> -> redirects to xbox.com/th-TH/games/store/...) embeds its data in
// `window.__PRELOADED_STATE__`; we read core2.products.productSummaries[<ID>] instead of scraping text. THB only, never converted.
import { makeImage, type GameImage } from "./image-hosts.ts";
import { buildMedia, mediaImage, mediaVideo, type GameMedia } from "./media.ts";

export type Price =
  | { kind: "free" }
  | { kind: "paid"; amount: number; regular: number | null; discountPercent: number | null; saleEndsAt: string | null };
export type Thai = { interface: boolean | null; audio: boolean | null; subtitles: boolean | null; languagesRaw: string | null };
export type Status = "ok" | "below-rating" | "not-game" | "adult" | "not-found";

/** The parts of a productSummary that we read. */
export type Summary = {
  productId?: string;
  title?: string;
  productKind?: string;
  publisherName?: string | null;
  developerName?: string | null;
  releaseDate?: string | null;
  availableOn?: string[] | null;
  averageRating?: number | null;
  ratingCount?: number | null;
  includedWithPassesProductIds?: string[] | null;
  preferredSkuId?: string | null;
  isBundle?: boolean | null;
  images?: Record<string, unknown> | null;
  cmsVideos?: { url?: string; purpose?: string; title?: string; previewImage?: { url?: string } | null }[] | null;
  videos?: { url?: string; purpose?: string; title?: string; previewImage?: { url?: string } | null }[] | null;
  contentRating?: { boardName?: string; rating?: string; ratingAge?: number; descriptors?: string[]; disclaimers?: string[] } | null;
  languagesSupported?: Record<string, { areSubtitlesSupported?: boolean; isAudioSupported?: boolean; isInterfaceSupported?: boolean; languageDisplayName?: string }> | null;
  specificPrices?: { purchaseable?: SpecificPrice[] | null } | null;
};
export type SpecificPrice = {
  skuId?: string;
  discountPercentage?: number;
  eligibilityInfo?: { eligibility?: string; type?: string } | null;
  endDateUtc?: string;
  listPrice?: number;
  msrp?: number;
  currency?: string;
};

const PLATFORM_NAMES: Record<string, string> = {
  XboxSeriesX: "Xbox Series X|S",
  XboxOne: "Xbox One",
  PC: "PC",
  Handheld: "Handheld",
  Xbox360: "Xbox 360",
  Mobile: "Mobile",
  HoloLens: "HoloLens",
};
/** Platforms exactly as the page lists them; an id we do not know is kept as-is (never dropped, never guessed). */
export const platformsOf = (s: Summary): string[] => (s.availableOn ?? []).map((p) => PLATFORM_NAMES[p] ?? p);

/** "MM/DD/YYYY HH:mm:ss" (UTC, as the store writes it) -> ISO 8601 UTC. Anything else -> null. */
export function saleEnd(raw: string | undefined): string | null {
  const m = raw?.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})$/);
  if (!m) return null;
  const [, mo, d, y, h, mi, se] = m;
  const iso = `${y}-${mo}-${d}T${h}:${mi}:${se}Z`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

/**
 * The normal price for everybody: the preferred SKU's purchaseable offer with eligibility "None"
 * (Game Pass member discounts are "Remediation" offers and are ignored). Not THB or no such offer -> null.
 */
export function priceOf(s: Summary): { price: Price | null; note: string | null } {
  const offers = s.specificPrices?.purchaseable ?? [];
  const open = offers.filter((o) => (o.eligibilityInfo?.eligibility ?? "None") === "None" && (!s.preferredSkuId || o.skuId === s.preferredSkuId));
  if (open.length === 0) return { price: null, note: offers.length ? "มีแต่ราคาเฉพาะสมาชิก/เงื่อนไขพิเศษ ไม่เดาเป็นราคาปกติ" : "หน้าไม่แสดงราคาซื้อ" };
  const o = open[0];
  if (o.currency !== "THB") return { price: null, note: `ราคาไม่ใช่บาท (${o.currency ?? "?"}) จึงไม่เก็บ` };
  if (typeof o.listPrice !== "number") return { price: null, note: "หน้าไม่แสดงราคาซื้อ" };
  const note = open.length > 1 ? `มีราคาซื้อสำหรับทุกคนหลายรายการ (${open.length}) – ใช้รายการแรกของ SKU หลัก` : null;
  if (o.listPrice === 0) return { price: { kind: "free" }, note };
  const sale = typeof o.msrp === "number" && o.msrp > o.listPrice;
  return {
    price: {
      kind: "paid",
      amount: o.listPrice,
      regular: sale ? o.msrp! : null,
      discountPercent: sale ? (o.discountPercentage ?? null) : null,
      saleEndsAt: sale ? saleEnd(o.endDateUtc) : null,
    },
    note,
  };
}

/** Thai support from the page's language table. No table at all = unknown (null), a table without th-TH = false. */
export function thaiOf(s: Summary): Thai {
  const langs = s.languagesSupported;
  if (!langs || Object.keys(langs).length === 0) return { interface: null, audio: null, subtitles: null, languagesRaw: null };
  const supported = Object.entries(langs).filter(([, v]) => v.isInterfaceSupported || v.isAudioSupported || v.areSubtitlesSupported);
  const languagesRaw = supported.map(([code, v]) => v.languageDisplayName ?? code).join(", ") || null;
  const th = langs["th-TH"];
  return {
    interface: !!th?.isInterfaceSupported,
    audio: !!th?.isAudioSupported,
    subtitles: !!th?.areSubtitlesSupported,
    languagesRaw,
  };
}

const FIRST_PARTY = /^(xbox game studios|microsoft studios|microsoft corporation|microsoft game studios|xbox game studios publishing)$/i;
/** First-party = the publisher the page shows is one of Microsoft's own labels (Bethesda, Activision … are not counted). */
export const isFirstParty = (publisher: string | null | undefined) => !!publisher && FIRST_PARTY.test(publisher.trim());

const SEXUAL = /sexual|nudity|\bsex\b|porn|เนื้อหาทางเพศ|ภาพเปลือย|เปลือย|ลามก|โป๊|เพศ/i;
/** Adult-only (ESRB AO / PEGI-style 18 with sexual descriptors) or sexual content descriptors. */
export function adultReason(s: Summary): string | null {
  const c = s.contentRating;
  if (!c) return null;
  if (/^(AO|adults only)/i.test(c.rating ?? "")) return `เรท ${c.boardName ?? ""} ${c.rating}`.trim();
  const text = [...(c.descriptors ?? []), ...(c.disclaimers ?? [])].find((d) => SEXUAL.test(d));
  return text ? `ตัวบอกเนื้อหา: ${text}` : null;
}

const NOT_GAME_TITLE = /\b(demo|trial|season pass|add-?on|dlc|expansion pass|currency|coins|upgrade)\b|\bbundle upgrade\b/i;
/** Why this product is not a game for us (DLC, add-on, app, demo, bundle upgrade …), or null when it is a game. */
export function notGameReason(s: Summary): string | null {
  if (s.productKind !== "Game") return `productKind=${s.productKind ?? "?"}`;
  if (s.isBundle) return "bundle";
  if (s.title && NOT_GAME_TITLE.test(s.title)) return `ชื่อเป็น demo/DLC/upgrade: ${s.title}`;
  return null;
}

/** Slug in the product URL: /<lang>/p/<slug>/<id> or xbox.com/.../games/store/<slug>/<id>. */
export function slugFromUrl(url: string): { slug: string; productId: string } | null {
  const m = url.match(/\/(?:p|games\/store)\/([a-z0-9-]+)\/([a-z0-9]{12})(?:[/?#]|$)/i);
  return m ? { slug: m[1].toLowerCase(), productId: m[2].toUpperCase() } : null;
}

/** Slug that does not collide with other sources' slugs: the clash gets `-xbox`. */
export const uniqueSlug = (slug: string, taken: Set<string>) => (taken.has(slug) ? `${slug}-xbox` : slug);

export type PreloadedState = { core2?: { products?: { productSummaries?: Record<string, Summary> } } };
/** Pulls the `__PRELOADED_STATE__` object out of the page HTML (balanced-brace scan, string-aware). */
export function preloadedState(html: string): PreloadedState | null {
  const key = "window.__PRELOADED_STATE__ = ";
  const start = html.indexOf(key);
  if (start < 0) return null;
  let i = start + key.length;
  const from = i;
  let depth = 0;
  let inStr = false;
  for (; i < html.length; i++) {
    const c = html[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      try {
        return JSON.parse(html.slice(from, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Game Pass plan names as the page words them: "รวมอยู่ใน <plan>" / "Included with <plan>" lines of the rendered page. */
export function gamePassNames(pageText: string, passIds: string[] | null | undefined): { names: string[]; note: string | null } {
  if (!passIds?.length) return { names: [], note: null };
  const names = new Set<string>();
  for (const line of pageText.split("\n")) {
    const m = line.trim().match(/^(?:รวมอยู่ใน|Included with)\s+(.+Game Pass.*)$/i);
    if (m) names.add(m[1].trim());
  }
  if (names.size) return { names: [...names], note: null };
  return { names: passIds.map((id) => `pass:${id}`), note: "หน้ามีรหัส Game Pass แต่ไม่แสดงชื่อแผนในข้อความ – เก็บเป็นรหัสตามที่หน้าให้มา" };
}

export const ratingOf = (s: Summary) => {
  const count = typeof s.ratingCount === "number" && s.ratingCount > 0 ? s.ratingCount : null;
  const stars = count !== null && typeof s.averageRating === "number" && s.averageRating > 0 ? s.averageRating : null;
  return { stars, count };
};

export const meetsRating = (r: { stars: number | null; count: number | null }, minStars: number, minCount: number) =>
  r.stars !== null && r.count !== null && r.stars >= minStars && r.count >= minCount;

/** Cards on a list page: `data-bi-pid` + the product link. `rank` is the position in the list (1-based). */
export type Card = { productId: string; slug: string; title: string; url: string; rank: number };

// Cover preference: poster (2:3), then box art (square), then super hero art (wide). Size is what the page states.
export function coverOf(s: Summary): GameImage | null {
  for (const key of ["poster", "boxArt", "superHeroArt"]) {
    const i = s.images?.[key] as { url?: string; width?: number; height?: number } | undefined;
    const img = makeImage("msstore", i?.url, i?.width, i?.height);
    if (img) return img;
  }
  return null;
}

/** Why a product page gave no trailer: which video-ish fields exist and with which `purpose` (printed by the importer so the real cause is visible in the run log). */
export function videoDiagnosis(s: Summary): string {
  const rec = s as Record<string, unknown>;
  const fields = Object.keys(rec).filter((k) => /video|trailer/i.test(k));
  const purposes = [...(s.cmsVideos ?? []), ...(s.videos ?? [])].map((v) => v.purpose ?? "(none)");
  return `video fields: ${fields.join(",") || "none"}; purposes: ${purposes.join(",") || "no items"}`;
}

/** Screenshots (`images.screenshots`) and trailers (`cmsVideos` / `videos`, HLS manifests on cdn.trailers.xboxservices.com) of the product page. */
export function mediaOf(s: Summary, checkedAt: string): GameMedia | null {
  const shots = (s.images?.screenshots as { url?: string; width?: number; height?: number }[] | undefined) ?? [];
  const vids = [...(s.cmsVideos ?? []), ...(s.videos ?? [])].filter((v) => !v.purpose || /^(hero)?trailer$/i.test(v.purpose)); // "HeroTrailer" = the main trailer (31 games had only that, run 21 Dec 2026)
  return buildMedia(
    "msstore",
    checkedAt,
    vids.map((v) => mediaVideo("msstore", { src: v.url, poster: v.previewImage?.url, title: v.title })),
    shots.map((x) => mediaImage("msstore", x.url, null, x.width, x.height)),
  );
}
