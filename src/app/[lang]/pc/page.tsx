import type { Metadata } from "next";
import { Suspense } from "react";
import { ListFallback } from "@/components/ListFallback";
import { alternatesFor, openGraphFor, fill, formatDate, getDictionary, langOf, plain, type Locale } from "@/i18n";
import { PC_CHECKED_AT, PC_PRICE_CHECKED_AT, PC_GAMES, STEAM_URL, filterPc } from "@/lib/pc";
import { PcBrowser } from "./PcBrowser";
import { PcCard } from "./PcCard";
import { crossLabelMap } from "@/lib/cross-platform";
import s from "../games/games.module.css";

export async function generateMetadata({ params }: PageProps<"/[lang]/pc">): Promise<Metadata> {
  const lang = await langOf(params);
  const t = getDictionary(lang).pc;
  return { title: t.title, description: t.description, alternates: alternatesFor(lang, "/pc"), openGraph: openGraphFor(lang, "/pc") };
}

function StaticList({ lang }: { lang: Locale }) {
  const dict = getDictionary(lang);
  const cross = crossLabelMap("pc", getDictionary(lang).cross);
  const all = filterPc(PC_GAMES, "", "all", false, "popular");
  return (
    <>
      <p className={s.count}>{fill(dict.list.count, { n: all.length })}</p>
      <ul className={s.grid}>
        {all.map((g, i) => <PcCard key={g.slug} game={g} index={i} lang={lang} t={plain(dict.pc)} cross={cross[g.slug]} />)}
      </ul>
    </>
  );
}

function Content({ lang }: { lang: Locale }) {
  const dict = getDictionary(lang);
  const t = dict.pc;
  const date = <time dateTime={PC_CHECKED_AT}>{formatDate(lang, PC_CHECKED_AT)}</time>;
  const priceDay = <time dateTime={PC_PRICE_CHECKED_AT}>{formatDate(lang, PC_PRICE_CHECKED_AT)}</time>;
  return (
    <section className={`container ${s.page}`} data-platform="pc">
      <span className="eyebrow">{t.eyebrow}</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>{t.h1}</h1>
      <p className={s.lead}>{t.lead(PC_GAMES.length)}</p>
      <p className={s.source}>
        {t.dataFrom} <a href={STEAM_URL} target="_blank" rel="noopener">Steam</a> · {t.checked} {date}
      </p>
      <p className={s.source}>{t.priceAsOf} {priceDay} · {t.priceNote}</p>
      <Suspense fallback={<ListFallback loading={dict.list.loading}><StaticList lang={lang} /></ListFallback>}>
        <PcBrowser cross={crossLabelMap("pc", dict.cross)} lang={lang} l={dict.list} t={plain(t)} />
      </Suspense>
    </section>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/pc">) {
  const lang = await langOf(params);
  return <Content lang={lang} />;
}
