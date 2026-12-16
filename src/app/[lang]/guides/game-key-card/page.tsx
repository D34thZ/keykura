import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";
import { alternatesFor, openGraphFor, getDictionary, langOf } from "@/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/guides/game-key-card">): Promise<Metadata> {
  const lang = await langOf(params);
  const t = getDictionary(lang).guide;
  return { title: t.metaTitle, description: t.desc, alternates: alternatesFor(lang, "/guides/game-key-card"), openGraph: openGraphFor(lang, "/guides/game-key-card", undefined, "/opengraph-image") };
}

export default async function Page({ params }: PageProps<"/[lang]/guides/game-key-card">) {
  const lang = await langOf(params);
  const t = getDictionary(lang).guide;
  return <ComingSoon lang={lang} eyebrow={t.eyebrow} title={t.title} desc={t.desc} />;
}
