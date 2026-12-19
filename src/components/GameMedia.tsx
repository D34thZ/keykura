import index from "@/lib/media-index.generated.json";
import { MediaGallery } from "./MediaGallery";
import type { Locale } from "@/i18n";

const INDEX = index as unknown as { [slug: string]: [number, number, number] | undefined };
const SOURCES = ["nintendo", "psstore", "steam", "msstore"] as const;

/** Server wrapper: renders the gallery only for games that have store media (generated index, a few bytes per game). */
export function GameMedia({ slug, title, lang }: { slug: string; title: string; lang: Locale }) {
  const e = INDEX[slug];
  if (!e) return null;
  return <MediaGallery slug={slug} title={title} lang={lang} total={e[0] + e[1]} source={SOURCES[e[2]]} />;
}
