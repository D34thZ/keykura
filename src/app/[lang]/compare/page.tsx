import type { Metadata } from "next";
import { alternatesFor, openGraphFor, getDictionary, langOf } from "@/i18n";
import { CROSS_GROUPS, cheapestSlugs } from "@/lib/cross-platform";
import { normalize } from "@/lib/games";
import { getEntry, imageOf } from "@/lib/catalog";
import { CompareBrowser, type CompareRow } from "./CompareBrowser";
import s from "../games/games.module.css";

export async function generateMetadata({ params }: PageProps<"/[lang]/compare">): Promise<Metadata> {
  const lang = await langOf(params);
  const t = getDictionary(lang).cross.page;
  return { title: t.title, description: t.description, alternates: alternatesFor(lang, "/compare"), openGraph: openGraphFor(lang, "/compare", undefined, "games") };
}

export default async function Page({ params }: PageProps<"/[lang]/compare">) {
  const lang = await langOf(params);
  const dict = getDictionary(lang);
  const t = dict.cross;
  const rows: CompareRow[] = CROSS_GROUPS.map((g) => {
    const cheap = cheapestSlugs(g);
    return {
      key: g.key,
      title: g.title,
      search: normalize(g.title),
      image: g.entries.map((e) => getEntry(e.slug)).map((x) => (x ? imageOf(x) : null)).find(Boolean)?.url,
      entries: g.entries.map((e) => ({ platform: e.platform, slug: e.slug, baht: e.baht, cheapest: cheap.has(e.slug) })),
    };
  });
  return (
    <section className={`container ${s.page}`}>
      <span className="eyebrow">{t.page.eyebrow}</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>{t.page.h1}</h1>
      <p className={s.lead}>{t.page.lead(rows.length)}</p>
      <p className={s.source}>{t.page.priceNote}</p>
      <CompareBrowser lang={lang} rows={rows} labels={{
          platforms: t.platforms, unconfirmed: t.unconfirmed, free: t.free, cheapest: t.cheapest,
          search: t.page.search, placeholder: t.page.placeholder, count: t.page.count, empty: t.page.empty,
        }} />
      <p className={s.source} style={{ marginTop: "24px" }}>{t.cheapestNote}</p>
    </section>
  );
}
