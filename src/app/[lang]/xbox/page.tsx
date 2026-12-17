import type { Metadata } from "next";
import { Suspense } from "react";
import { ListFallback } from "@/components/ListFallback";
import { alternatesFor, openGraphFor, fill, formatDate, getDictionary, langOf, plain, type Locale } from "@/i18n";
import { XBOX_CHECKED_AT, XBOX_GAMES, XBOX_GROUPS, XBOX_PRICE_CHECKED_AT, XBOX_STORE_URL, filterXbox } from "@/lib/xbox";
import { crossLabelMap } from "@/lib/cross-platform";
import { XboxBrowser } from "./XboxBrowser";
import { XboxCard } from "./XboxCard";
import s from "../games/games.module.css";

export async function generateMetadata({ params }: PageProps<"/[lang]/xbox">): Promise<Metadata> {
  const lang = await langOf(params);
  const t = getDictionary(lang).xbox;
  return { title: t.title, description: t.description, alternates: alternatesFor(lang, "/xbox"), openGraph: openGraphFor(lang, "/xbox") };
}

function StaticList({ lang }: { lang: Locale }) {
  const dict = getDictionary(lang);
  const cross = crossLabelMap("xbox", dict.cross);
  const all = filterXbox(XBOX_GROUPS, { gamepass: false, sale: false, first: false, thai: false, sort: "popular" });
  return (
    <>
      <p className={s.count}>{fill(dict.list.count, { n: all.length })}</p>
      <ul className={s.grid}>
        {all.map((g, i) => <XboxCard key={g.key} group={g} index={i} lang={lang} t={plain(dict.xbox)} cross={cross} />)}
      </ul>
    </>
  );
}

function Content({ lang }: { lang: Locale }) {
  const dict = getDictionary(lang);
  const t = dict.xbox;
  const date = <time dateTime={XBOX_CHECKED_AT}>{formatDate(lang, XBOX_CHECKED_AT)}</time>;
  const priceDay = <time dateTime={XBOX_PRICE_CHECKED_AT}>{formatDate(lang, XBOX_PRICE_CHECKED_AT)}</time>;
  return (
    <section className={`container ${s.page}`} data-platform="xbox">
      <span className="eyebrow">{t.eyebrow}</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>{t.h1}</h1>
      <p className={s.lead}>{t.lead(XBOX_GROUPS.length, XBOX_GAMES.length)}</p>
      <p className={s.source}>
        <strong>{t.criteriaLabel}:</strong> {t.criteria}
      </p>
      <p className={s.source}>
        {t.dataFrom} <a href={XBOX_STORE_URL} target="_blank" rel="noopener">{t.storeName}</a> · {t.checked} {date}
      </p>
      <p className={s.source}>{t.priceAsOf} {priceDay} · {t.priceNote}</p>
      <Suspense fallback={<ListFallback loading={dict.list.loading}><StaticList lang={lang} /></ListFallback>}>
        <XboxBrowser cross={crossLabelMap("xbox", dict.cross)} lang={lang} l={dict.list} t={plain(t)} />
      </Suspense>
    </section>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/xbox">) {
  const lang = await langOf(params);
  return <Content lang={lang} />;
}
