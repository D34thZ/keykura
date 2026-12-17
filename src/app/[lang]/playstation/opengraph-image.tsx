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
  return pageCard(t.ps5.title, "PlayStation 5", "blue");
}
