import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";
import { alternatesFor, getDictionary, langOf } from "@/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/guides/game-key-card">): Promise<Metadata> {
  const lang = await langOf(params);
  return { title: getDictionary(lang).guide.metaTitle, alternates: alternatesFor(lang, "/guides/game-key-card") };
}

export default async function Page({ params }: PageProps<"/[lang]/guides/game-key-card">) {
  const lang = await langOf(params);
  const t = getDictionary(lang).guide;
  return <ComingSoon lang={lang} eyebrow={t.eyebrow} title={t.title} desc={t.desc} />;
}
