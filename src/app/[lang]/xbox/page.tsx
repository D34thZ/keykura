import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";
import { alternatesFor, getDictionary, langOf, openGraphFor } from "@/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/xbox">): Promise<Metadata> {
  const lang = await langOf(params);
  const t = getDictionary(lang).xbox;
  return { title: t.title, description: t.description, alternates: alternatesFor(lang, "/xbox"), openGraph: openGraphFor(lang, "/xbox", undefined, "home") };
}

export default async function Page({ params }: PageProps<"/[lang]/xbox">) {
  const lang = await langOf(params);
  const t = getDictionary(lang).xbox;
  return (
    <div data-platform="xbox">
      <ComingSoon lang={lang} eyebrow={t.eyebrow} title={t.heading} desc={t.desc} />
    </div>
  );
}
