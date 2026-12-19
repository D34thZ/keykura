import Link from "next/link";
import { SITE_URL } from "@/lib/site";
import { gameHref, imageOf } from "@/lib/catalog";
import type { CatalogEntry } from "@/lib/catalog";
import { formatDate, getDictionary, localeHref, plain, type Locale } from "@/i18n";
import { type XboxGame, baht, formatBaht, otherEditions, priceDate, xboxPublisher, xboxThaiBadge } from "@/lib/xbox";
import { xboxPriceStats } from "@/lib/xbox-history";
import { XboxPrice, passBadgeText, xboxReviewText } from "@/components/XboxPrice";
import { PriceHistory } from "@/components/PriceHistoryChart";
import { CrossPlatform } from "@/components/CrossPlatform";
import { groupForSlug } from "@/lib/cross-platform";
import { GameCover } from "@/components/GameCover";
import { GameMedia } from "@/components/GameMedia";
import s from "../games.module.css";

function ThaiRow({ label, value, d }: { label: string; value: boolean | null; d: { yes: string; no: string; unconfirmed: string } }) {
  const [text, cls] = value === true ? [d.yes, "badge badge-ok"] : value === false ? [d.no, "badge"] : [d.unconfirmed, "badge badge-warn"];
  return <li><span>{label}</span><span className={cls}>{text}</span></li>;
}

export function XboxDetail({ game: g, more, lang, searchParams }: { game: XboxGame; more: CatalogEntry[]; lang: Locale; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const dict = getDictionary(lang);
  const d = dict.detail;
  const t = plain(dict.xbox);
  const price = baht(g);
  const pub = xboxPublisher(g);
  const ldObj: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: g.title,
    gamePlatform: g.platforms.length ? g.platforms : "Xbox",
    inLanguage: lang,
    url: `${SITE_URL}${localeHref(lang, gameHref(g.slug))}`,
  };
  if (pub) ldObj.publisher = { "@type": "Organization", name: pub };
  if (g.releaseDate) ldObj.datePublished = g.releaseDate;
  // offers only when the store gave a baht price (null = unconfirmed -> no offer at all)
  if (price !== null) ldObj.offers = { "@type": "Offer", price, priceCurrency: "THB", url: g.sourceUrl };
  const ld = JSON.stringify(ldObj).replace(/</g, "\\u003c");
  const checked = <time dateTime={g.checkedAt}>{formatDate(lang, g.checkedAt)}</time>;
  const priceDay = <time dateTime={priceDate(g)}>{formatDate(lang, priceDate(g))}</time>;
  const stats = xboxPriceStats(g.productId);
  const b = xboxThaiBadge(g);
  const pass = passBadgeText(g, t);
  const editions = otherEditions(g);

  return (
    <section className={`container ${s.page}`} data-platform="xbox">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      <nav aria-label={d.crumbsAria} className={s.crumbs}>
        <ol>
          <li><Link href={localeHref(lang, "/")}>{d.home}</Link></li>
          <li><Link href={localeHref(lang, "/xbox")}>{t.crumb}</Link></li>
          <li aria-current="page">{g.title}</li>
        </ol>
      </nav>

      <span className="eyebrow">{t.detailEyebrow}</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em", overflowWrap: "anywhere" }}>{g.title}</h1>
      <div className={s.meta}>
        <p>{d.publisher}: {pub || d.unconfirmed}</p>
        <p>{t.platformsLabel}: {g.platforms.join(" · ") || d.unconfirmed}</p>
      </div>
      <div className={s.badges}>
        {pass && <span className="badge badge-ok">{pass}</span>}
        {g.firstParty && <span className="badge badge-red">{t.firstParty}</span>}
      </div>

      <GameCover image={g.image} title={g.title} lang={lang} size="hero" priority />

      <GameMedia slug={g.slug} title={g.title} lang={lang} />
      <div className={s.detail}>
        <div className={s.panel}>
          <h2>{t.priceHeading}</h2>
          <XboxPrice game={g} t={t} lang={lang} showUntil />
          <p className={s.note}>
            {t.priceAsOf} {priceDay} · <a className={s.link} href={g.sourceUrl} target="_blank" rel="noopener">{t.priceSource}</a> · {d.priceMayChange}
          </p>
          <p className={s.note}>{t.priceDownloadNote}</p>
          {stats.lowest && (
            <p className={s.note}>
              {d.lowest}: {formatBaht(stats.lowest.price)} (<time dateTime={stats.lowest.date}>{formatDate(lang, stats.lowest.date)}</time>)
            </p>
          )}
          {stats.since && (
            <p className={s.note}>
              {stats.lowest ? d.trackingSince : d.priceTrackingSince} <time dateTime={stats.since}>{formatDate(lang, stats.since)}</time>
            </p>
          )}
          <PriceHistory lang={lang} source="msstore" id={g.productId} path={gameHref(g.slug)} anchor="price-history" searchParams={searchParams} />
        </div>

        <div className={s.panel}>
          <h2>{t.passHeading}</h2>
          {pass ? <div className={s.badges}><span className="badge badge-ok">{pass}</span></div> : <p>{t.passNone}</p>}
        </div>

        <div className={s.panel}>
          <h2>{t.thaiHeading}</h2>
          <ul className={s.unknown}>
            <ThaiRow label={t.thaiScreen} value={g.thai.interface} d={d} />
            <ThaiRow label={t.thaiVoice} value={g.thai.audio} d={d} />
            <ThaiRow label={t.thaiSubs} value={g.thai.subtitles} d={d} />
          </ul>
          <div className={s.badges}><span className={b.ok ? "badge badge-ok" : "badge"}>{t.badges[b.key]}</span></div>
          {g.thai.languagesRaw && (
            <details className={s.details}>
              <summary>{d.languagesRaw}</summary>
              <p>{g.thai.languagesRaw}</p>
            </details>
          )}
        </div>

        <div className={s.panel}>
          <h2>{t.reviewsHeading}</h2>
          <p>{xboxReviewText(g, lang, t)}</p>
          <p className={s.note}>{t.reviewsNote}</p>
        </div>

        {editions.length > 0 && (
          <div className={s.panel}>
            <h2>{t.editionsHeading}</h2>
            <p className={s.note}>{t.editionsNote}</p>
            <ul className={s.unknown}>
              {editions.map((m) => (
                <li key={m.slug}>
                  <Link className={s.link} href={localeHref(lang, gameHref(m.slug))}>{m.title}</Link>
                  <span>{m.price === null ? d.unconfirmed : m.price.kind === "free" ? t.free : formatBaht(m.price.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className={s.panel}>
          <h2>{t.soldHeading}</h2>
          <ul className={s.unknown}>
            <li><span>{t.soldDigital}</span><span className="badge badge-ok">{t.soldDigitalYes}</span></li>
            <li><span>{t.soldDisc}</span><span className="badge badge-warn">{d.unconfirmed}</span></li>
          </ul>
        </div>

        <div className={s.panel}>
          <h2>{d.gameInfo}</h2>
          <ul className={s.unknown}>
            <li><span>{d.developer}</span><span>{g.developer ?? d.unconfirmed}</span></li>
            <li><span>{d.publisher}</span><span>{g.publisher ?? d.unconfirmed}</span></li>
            <li>
              <span>{d.releaseDate}</span>
              <span>{g.releaseDate ? <time dateTime={g.releaseDate}>{formatDate(lang, g.releaseDate)}</time> : d.unconfirmed}</span>
            </li>
          </ul>
        </div>

        <div className={s.panel}>
          <h2>{d.sources}</h2>
          <ul className={s.srcList}>
            <li>
              <a className={s.link} href={g.sourceUrl} target="_blank" rel="noopener">{t.storeName} – {g.title}</a> · {d.lastChecked} {checked}
            </li>
          </ul>
        </div>

        <p><Link className={s.report} href={localeHref(lang, "/about#report")}>{d.reportLink}</Link></p>
      </div>

      <CrossPlatform group={groupForSlug(g.slug)} currentSlug={g.slug} lang={lang} />

      {more.length > 0 && (
        <div className={s.more}>
          <h2>{d.more}</h2>
          <ul className={s.grid}>
            {more.map((m, i) => {
              if (m.kind !== "xbox") return null;
              return (
                <li key={m.slug} className={s.card}>
                  <GameCover image={imageOf(m)} title={m.title} lang={lang} index={i} />
                  <div className={s.body}>
                    <h3><Link href={localeHref(lang, gameHref(m.slug))}>{m.title}</Link></h3>
                    <p>{m.publisher}</p>
                    <XboxPrice game={m.xbox} t={t} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
