import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListFallback } from "@/components/ListFallback";
import { alternatesFor, openGraphFor, fill, getDictionary, langOf, localeHref, plain, type Locale } from "@/i18n";
import { ALL_GAMES } from "@/lib/all-games";
import { PAGE_SIZE, filterAll } from "@/lib/all-games-filter";
import { AllGameCard } from "./AllGameCard";
import { AllGamesBrowser } from "./AllGamesBrowser";
import s from "./games.module.css";

export async function generateMetadata({ params }: PageProps<"/[lang]/games">): Promise<Metadata> {
  const lang = await langOf(params);
  const t = getDictionary(lang).allGames;
  return { title: t.title, description: t.description, alternates: alternatesFor(lang, "/games"), openGraph: openGraphFor(lang, "/games") };
}

// Static HTML (and until hydration): the first page of the unfiltered list. The rest is reachable through ?page=.
function StaticList({ lang }: { lang: Locale }) {
  const dict = getDictionary(lang);
  const all = filterAll(ALL_GAMES, { q: "", platforms: [], thai: false, sale: false, sort: "latest" });
  return (
    <>
      <p className={s.count}>{fill(dict.list.count, { n: all.length })}</p>
      <ul className={s.grid}>
        {all.slice(0, PAGE_SIZE).map((g, i) => <AllGameCard key={g.s} game={g} index={i} lang={lang} l={dict.list} t={plain(dict.allGames)} />)}
      </ul>
    </>
  );
}

function Content({ lang }: { lang: Locale }) {
  const dict = getDictionary(lang);
  const t = dict.allGames;
  return (
    <section className={`container ${s.page}`}>
      <span className="eyebrow">{t.eyebrow}</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>{t.h1}</h1>
      <p className={s.lead}>{t.lead}</p>
      <p className={s.source}>{t.sourcesNote}</p>
      <p className={s.source}>
        <Link className={s.link} href={localeHref(lang, "/switch2")}>{t.switch2Link}</Link>
        {" · "}
        <Link className={s.link} href={localeHref(lang, "/compare")}>{dict.cross.page.seeAll}</Link>
      </p>
      <Suspense fallback={<ListFallback loading={dict.list.loading}><StaticList lang={lang} /></ListFallback>}>
        <AllGamesBrowser games={ALL_GAMES} lang={lang} l={dict.list} t={plain(t)} />
      </Suspense>
    </section>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/games">) {
  const lang = await langOf(params);
  return <Content lang={lang} />;
}
