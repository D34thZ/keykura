import type { Metadata } from "next";
import { Suspense } from "react";
import { alternatesFor, fill, formatDate, getDictionary, langOf, plain, type Locale } from "@/i18n";
import { EDITIONS, PRICE_SOURCE_URL, filterEditions } from "@/lib/editions";
import prices from "@/data/upgrade-prices.json";
import { EditionCard } from "./EditionCard";
import { EditionsBrowser } from "./EditionsBrowser";
import s from "../games/games.module.css";

export async function generateMetadata({ params }: PageProps<"/[lang]/editions">): Promise<Metadata> {
  const lang = await langOf(params);
  const t = getDictionary(lang).editionsPage;
  return { title: t.title, description: t.description, alternates: alternatesFor(lang, "/editions") };
}

function StaticList({ lang }: { lang: Locale }) {
  const dict = getDictionary(lang);
  const all = filterEditions(EDITIONS, "", "all");
  return (
    <>
      <p className={s.count}>{fill(dict.list.count, { n: all.length })}</p>
      <ul className={s.grid}>
        {all.map((e, i) => <EditionCard key={e.slug} edition={e} index={i} lang={lang} l={dict.list} t={plain(dict.editionsPage)} />)}
      </ul>
    </>
  );
}

function Content({ lang }: { lang: Locale }) {
  const dict = getDictionary(lang);
  const t = dict.editionsPage;
  const thChecked = EDITIONS[0].checkedAt;
  const thUrl = EDITIONS[0].sourceUrl;
  const priceChecked = prices[0]?.checkedAt ?? thChecked;
  return (
    <section className={`container ${s.page}`}>
      <span className="eyebrow">{t.eyebrow}</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>{t.h1}</h1>
      <p className={s.lead}>{t.lead}</p>
      <p className={s.source}>
        {t.listFrom} <a href={thUrl} target="_blank" rel="noopener">Nintendo Thailand</a> · {t.checked}{" "}
        <time dateTime={thChecked}>{formatDate(lang, thChecked)}</time>
        {" · "}{t.priceFrom} <a href={PRICE_SOURCE_URL} target="_blank" rel="noopener">Nintendo Everything</a> · {t.checked}{" "}
        <time dateTime={priceChecked}>{formatDate(lang, priceChecked)}</time>
      </p>
      <div className={s.empty} style={{ textAlign: "left", padding: "20px 24px", marginTop: "20px" }}>
        <h2 style={{ fontSize: "1.1rem" }}>{t.howTitle}</h2>
        <p style={{ margin: "6px 0 0" }}>{t.how}</p>
      </div>
      <Suspense fallback={<StaticList lang={lang} />}>
        <EditionsBrowser lang={lang} l={dict.list} t={plain(t)} />
      </Suspense>
      <p className={s.source} style={{ marginTop: "24px" }}>{t.priceNote}</p>
    </section>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/editions">) {
  const lang = await langOf(params);
  return <Content lang={lang} />;
}
