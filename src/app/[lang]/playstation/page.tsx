import type { Metadata } from "next";
import { Suspense } from "react";
import { ListFallback } from "@/components/ListFallback";
import { alternatesFor, openGraphFor, fill, formatDate, getDictionary, langOf, plain, type Locale } from "@/i18n";
import { PS5_GAMES, PS5_LIST_URL, filterPs5 } from "@/lib/ps5";
import { Ps5Browser } from "./Ps5Browser";
import { Ps5Card } from "./Ps5Card";
import { crossLabelMap } from "@/lib/cross-platform";
import s from "../games/games.module.css";

export async function generateMetadata({ params }: PageProps<"/[lang]/playstation">): Promise<Metadata> {
  const lang = await langOf(params);
  const t = getDictionary(lang).ps5;
  return { title: t.title, description: t.description, alternates: alternatesFor(lang, "/playstation"), openGraph: openGraphFor(lang, "/playstation") };
}

function StaticList({ lang }: { lang: Locale }) {
  const dict = getDictionary(lang);
  const cross = crossLabelMap("ps5", getDictionary(lang).cross);
  const all = filterPs5(PS5_GAMES, "", "all", "latest");
  return (
    <>
      <p className={s.count}>{fill(dict.list.count, { n: all.length })}</p>
      <ul className={s.grid}>
        {all.map((g, i) => <Ps5Card key={g.slug} game={g} index={i} lang={lang} l={dict.list} t={plain(dict.ps5)} cross={cross[g.slug]} />)}
      </ul>
    </>
  );
}

function Content({ lang }: { lang: Locale }) {
  const dict = getDictionary(lang);
  const t = dict.ps5;
  const checkedAt = PS5_GAMES.map((g) => g.checkedAt).sort().at(-1) ?? "";
  return (
    <section className={`container ${s.page}`} data-platform="playstation">
      <span className="eyebrow">{t.eyebrow}</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>{t.h1}</h1>
      <p className={s.lead}>{t.lead(PS5_GAMES.length)}</p>
      <p className={s.source}>
        {t.dataFrom} <a href={PS5_LIST_URL} target="_blank" rel="noopener">PlayStation Thailand</a> · {t.checked}{" "}
        <time dateTime={checkedAt}>{formatDate(lang, checkedAt)}</time>
      </p>
      <Suspense fallback={<ListFallback loading={dict.list.loading}><StaticList lang={lang} /></ListFallback>}>
        <Ps5Browser cross={crossLabelMap("ps5", dict.cross)} lang={lang} l={dict.list} t={plain(t)} />
      </Suspense>
    </section>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/playstation">) {
  const lang = await langOf(params);
  return <Content lang={lang} />;
}
