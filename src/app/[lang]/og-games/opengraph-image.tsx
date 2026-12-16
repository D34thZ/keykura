// Lives outside /games on purpose: src/proxy.ts answers 404 for any single-segment /games/<x> that is not a game slug,
// so /games/opengraph-image would never be served. (proxy.ts is off limits for this task.)
import { LOCALES, getDictionary, langOf } from "@/i18n";
import { OG_SIZE, OG_TYPE, pageCard } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = "Keykura";

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export default async function Image({ params }: { params: Promise<{ lang: string }> }) {
  const lang = await langOf(params);
  const t = getDictionary(lang);
  return pageCard(t.games.title);
}
