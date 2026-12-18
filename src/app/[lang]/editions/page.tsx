import type { Metadata } from "next";
import { Suspense } from "react";
import { ListFallback } from "@/components/ListFallback";
import { alternatesFor, openGraphFor, fill, formatDate, getDictionary, langOf, plain, type Locale } from "@/i18n";
import { EDITIONS, ESHOP_TH_URL, TH_PRICE_CHECKED_AT, filterEditions, priceCounts } from "@/lib/editions";
import { thaiMap } from "@/lib/nintendo-lang";
import { EditionCard } from "./EditionCard";
import { EditionsBrowser } from "./EditionsBrowser";
import s from "../games/games.module.css";

export async function generateMetadata({ params }: PageProps<"/[lang]/editions">): Promise<Metadata> {
  const lang = await langOf(params);
  const t = getDictionary(lang).editionsPage;
  return { title: t.title, description: t.description, alternates: alternatesFor(lang, "/editions"), openGraph: openGraphFor(lang, "/editions") };
}

function StaticList({ lang }: { lang: Locale }) {
  const dict = getDictionary(lang);
  const all = filterEditions(EDITIONS, "", "all");
  const thai = thaiMap(EDITIONS.map((e) => e.slug));
  return (
    <>
      <p className={s.count}>{fill(dict.list.count, { n: all.length })}</p>
      <ul className={s.grid}>
        {all.map((e, i) => <EditionCard key={e.slug} edition={e} index={i} lang={lang} l={dict.list} t={plain(dict.editionsPage)} thai={thai[e.slug]} />)}
      </ul>
    </>
  );
}

function Content({ lang }: { lang: Locale }) {
  const dict = getDictionary(lang);
  const t = dict.editionsPage;
  const thChecked = EDITIONS[0].checkedAt;
  const thUrl = EDITIONS[0].sourceUrl;
  const counts = priceCounts(EDITIONS);
  return (
    <section className={`container ${s.page}`}>
      <span className="eyebrow">{t.eyebrow}</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>{t.h1}</h1>
      <p className={s.lead}>{t.lead}</p>
      <p className={s.source}>
        {t.listFrom} <a href={thUrl} target="_blank" rel="noopener">Nintendo Thailand</a> · {t.checked}{" "}
        <time dateTime={thChecked}>{formatDate(lang, thChecked)}</time>
        {" · "}{t.priceFrom} <a href={ESHOP_TH_URL} target="_blank" rel="noopener">Nintendo eShop {lang === "th" ? "ไทย" : "Thailand"}</a> · {t.checked}{" "}
        <time dateTime={TH_PRICE_CHECKED_AT}>{formatDate(lang, TH_PRICE_CHECKED_AT)}</time>
      </p>
      <p className={s.source} data-testid="price-summary">{fill(t.summary, counts)}</p>
      <div className={s.empty} style={{ textAlign: "left", padding: "20px 24px", marginTop: "20px" }}>
        <h2 style={{ fontSize: "1.1rem" }}>{t.howTitle}</h2>
        <p style={{ margin: "6px 0 0" }}>{t.how}</p>
      </div>
      <Suspense fallback={<ListFallback loading={dict.list.loading}><StaticList lang={lang} /></ListFallback>}>
        <EditionsBrowser thai={thaiMap(EDITIONS.map((e) => e.slug))} lang={lang} l={dict.list} t={plain(t)} />
      </Suspense>
      <p className={s.source} style={{ marginTop: "24px" }}>{t.priceNote}</p>
    </section>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/editions">) {
  const lang = await langOf(params);
  return <Content lang={lang} />;
}
