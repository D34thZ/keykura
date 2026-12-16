import { notFound } from "next/navigation";
import { LOCALES, langOf } from "@/i18n";
import { CATALOG, getEntry } from "@/lib/catalog";
import { OG_SIZE, OG_TYPE, gameCard } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const alt = "Keykura";

export function generateStaticParams() {
  return LOCALES.flatMap((lang) => CATALOG.map((e) => ({ lang, slug: e.slug })));
}

export default async function Image({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const lang = await langOf(params);
  const { slug } = await params;
  if (!getEntry(slug)) notFound();
  return gameCard(slug, lang);
}
