import { IMAGE_CREDIT, parseImage, type GameImage } from "@/lib/cover";
import type { Locale } from "@/i18n/config";
import { CoverImg } from "./CoverImg";
import s from "./GameCover.module.css";

/**
 * Cover tile for a game card or a game page head. Safe to use from server and client components (it takes plain props).
 * - Without an image (or one that is not on the store's own allowlisted domain) it is the Keykura tile: tinted by `index`, with initials.
 * - With an image: that tile stays behind it, the store image is hotlinked as-is (never cropped: object-fit: contain) and
 *   the credit "ภาพ: <store>" is always shown. If the image fails to load the tile shows – no broken icon.
 * - The box has a fixed aspect-ratio, so images never move the layout (CLS stays ~0).
 * - `priority` is only for the main image of a page (not lazy, fetchpriority high).
 */
export function GameCover({
  image, title, lang, index = 0, size = "card", priority = false, ratio,
}: { image?: GameImage | null; title: string; lang: Locale; index?: number; size?: "card" | "hero"; priority?: boolean; ratio?: string }) {
  const initials = title.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
  const safe = parseImage(image); // the UI re-checks the allowlist, whatever the data says
  const store = safe ? IMAGE_CREDIT[safe.source][lang === "th" ? "th" : "en"] : null;
  return (
    <div className={size === "hero" ? `${s.cover} ${s.hero}` : s.cover} style={{ ["--h" as string]: (index * 47) % 360, aspectRatio: ratio }} data-cover={safe ? "image" : "fallback"}>
      <span className={s.initials} aria-hidden="true">{initials}</span>
      {safe && store && (
        <CoverImg
          image={safe}
          alt={lang === "th" ? `ภาพปก ${title}` : `Cover of ${title}`}
          credit={lang === "th" ? `ภาพ: ${store}` : `Image: ${store}`}
          priority={priority}
        />
      )}
    </div>
  );
}
