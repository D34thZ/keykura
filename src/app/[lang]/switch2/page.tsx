import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListFallback } from "@/components/ListFallback";
import { alternatesFor, openGraphFor, fill, formatDate, getDictionary, langOf, localeHref, plain, type Locale } from "@/i18n";
import { GAMES, filterGames } from "@/lib/games";
import { GameCard } from "./GameCard";
import { GamesBrowser } from "./GamesBrowser";
import { thaiMap } from "@/lib/nintendo-lang";
import { crossLabelMap } from "@/lib/cross-platform";
import s from "../games/games.module.css";

export async function generateMetadata({ params }: PageProps<"/[lang]/switch2">): Promise<Metadata> {
  const lang = await langOf(params);
  const t = getDictionary(lang).games;
  return { title: t.title, description: t.description, alternates: alternatesFor(lang, "/switch2"), openGraph: openGraphFor(lang, "/switch2") };
}

// Shown in the static HTML (and until the client hydrates): the full, unfiltered list.
function StaticList({ lang }: { lang: Locale }) {
  const { list } = getDictionary(lang);
  const cross = crossLabelMap("switch2", getDictionary(lang).cross);
  const all = filterGames(GAMES, "", "all", "latest");
  const thai = thaiMap(GAMES.map((g) => g.slug));
  return (
    <>
      <p className={s.count}>{fill(list.count, { n: all.length })}</p>
      <ul className={s.grid}>
        {all.map((g, i) => <GameCard key={g.slug} game={g} index={i} lang={lang} l={list} cross={cross[g.slug]} thai={thai[g.slug]} />)}
      </ul>
    </>
  );
}

function Content({ lang }: { lang: Locale }) {
  const dict = getDictionary(lang);
  const t = dict.games;
  const { sourceUrl, checkedAt } = GAMES[0];
  return (
    <section className={`container ${s.page}`} data-platform="nintendo">
      <span className="eyebrow">{t.eyebrow}</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>{t.h1}</h1>
      <p className={s.lead}>{t.lead}</p>
      <p className={s.source}>
        {t.dataFrom} <a href={sourceUrl} target="_blank" rel="noopener">Nintendo Thailand</a> · {t.checked}{" "}
        <time dateTime={checkedAt}>{formatDate(lang, checkedAt)}</time>
      </p>
      <p className={s.source}><Link className={s.link} href={localeHref(lang, "/compare")}>{dict.cross.page.seeAll}</Link></p>
      <Suspense fallback={<ListFallback loading={dict.list.loading}><StaticList lang={lang} /></ListFallback>}>
        <GamesBrowser thai={thaiMap(GAMES.map((g) => g.slug))} cross={crossLabelMap("switch2", dict.cross)} lang={lang} l={dict.list} t={plain(t)} />
      </Suspense>
    </section>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/switch2">) {
  const lang = await langOf(params);
  return <Content lang={lang} />;
}
