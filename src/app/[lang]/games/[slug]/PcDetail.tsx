import Link from "next/link";
import { SITE_URL } from "@/lib/site";
import { gameHref, imageOf } from "@/lib/catalog";
import type { CatalogEntry } from "@/lib/catalog";
import { formatDate, getDictionary, localeHref, plain, type Locale } from "@/i18n";
import { type PcGame, formatBaht, pcPublisher, pcThaiBadge, priceDate, priceStats } from "@/lib/pc";
import { PcPrice, reviewText } from "@/components/PcPrice";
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

export function PcDetail({ game: g, more, lang, searchParams }: { game: PcGame; more: CatalogEntry[]; lang: Locale; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const dict = getDictionary(lang);
  const d = dict.detail;
  const t = plain(dict.pc);
  const thaiPrice = g.price && !g.price.free && g.price.currency === "THB" ? g.price.final : null;
  const ldObj: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: g.title,
    publisher: { "@type": "Organization", name: pcPublisher(g) },
    gamePlatform: "PC",
    inLanguage: lang,
    url: `${SITE_URL}${localeHref(lang, gameHref(g.slug))}`,
  };
  if (g.releaseDate) ldObj.datePublished = g.releaseDate;
  if (thaiPrice !== null) ldObj.offers = { "@type": "Offer", price: thaiPrice, priceCurrency: "THB", url: g.sourceUrl };
  const ld = JSON.stringify(ldObj).replace(/</g, "\\u003c");
  const checked = <time dateTime={g.checkedAt}>{formatDate(lang, g.checkedAt)}</time>;
  const priceDay = <time dateTime={priceDate(g)}>{formatDate(lang, priceDate(g))}</time>;
  const stats = priceStats(g);
  const b = pcThaiBadge(g);

  return (
    <section className={`container ${s.page}`} data-platform="pc">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      <nav aria-label={d.crumbsAria} className={s.crumbs}>
        <ol>
          <li><Link href={localeHref(lang, "/")}>{d.home}</Link></li>
          <li><Link href={localeHref(lang, "/pc")}>{d.pcGames}</Link></li>
          <li aria-current="page">{g.title}</li>
        </ol>
      </nav>

      <span className="eyebrow">PC · Steam</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em", overflowWrap: "anywhere" }}>{g.title}</h1>
      <div className={s.meta}>
        <p>{d.developer}: {g.developers.join(", ") || d.unconfirmed}</p>
        <p>{d.platform}: PC (Steam)</p>
      </div>

      <GameCover image={g.image} title={g.title} lang={lang} size="hero" priority />

      <GameMedia slug={g.slug} title={g.title} lang={lang} />
      <div className={s.detail}>
        <div className={s.panel}>
          <h2>{d.thaiHeading}</h2>
          <ul className={s.unknown}>
            <ThaiRow label={d.thaiInterface} value={g.thai.interface} d={d} />
            <ThaiRow label={d.thaiVoice} value={g.thai.audio} d={d} />
          </ul>
          <div className={s.badges}><span className={b.ok ? "badge badge-ok" : "badge"}>{t.badges[b.key]}</span></div>
          {g.languagesRaw && (
            <details className={s.details}>
              <summary>{d.languagesRaw}</summary>
              <p>{g.languagesRaw}</p>
            </details>
          )}
        </div>

        <div className={s.panel}>
          <h2>{d.steamPriceHeading}</h2>
          <PcPrice game={g} t={t} />
          <p className={s.note}>{d.steamPriceAsOf} {priceDay} · {d.priceMayChange}</p>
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
          <PriceHistory lang={lang} source="steam" id={g.appid} path={gameHref(g.slug)} anchor="price-history" searchParams={searchParams} />
        </div>

        <div className={s.panel}>
          <h2>{d.reviewsHeading}</h2>
          <p title={g.reviews ? `Steam: ${g.reviews.summary}` : undefined}>{reviewText(g, lang, t)}</p>
          {g.reviews && <p className={s.note}>{d.reviewLevel}: {g.reviews.summary}</p>}
        </div>

        <div className={s.panel}>
          <h2>{d.gameInfo}</h2>
          <ul className={s.unknown}>
            <li><span>{d.developer}</span><span>{g.developers.join(", ") || d.unconfirmed}</span></li>
            <li><span>{d.publisher}</span><span>{g.publishers.join(", ") || d.unconfirmed}</span></li>
            <li>
              <span>{d.releaseDate}</span>
              <span>
                {g.releaseDate ? <time dateTime={g.releaseDate}>{formatDate(lang, g.releaseDate)}</time> : g.releaseDateRaw ?? d.unconfirmed}
              </span>
            </li>
          </ul>
        </div>

        <div className={s.panel}>
          <h2>{d.soldHow}</h2>
          <ul className={s.unknown}>
            <li><span>{d.steamDigital}</span><span className="badge badge-ok">{d.steamYes}</span></li>
            <li><span>{d.pcDisc}</span><span className="badge badge-warn">{d.unconfirmed}</span></li>
          </ul>
        </div>

        <div className={s.panel}>
          <h2>{d.sources}</h2>
          <ul className={s.srcList}>
            <li>
              <a className={s.link} href={g.sourceUrl} target="_blank" rel="noopener">Steam – {g.title}</a> · {d.lastChecked} {checked}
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
              if (m.kind !== "pc") return null;
              const mb = pcThaiBadge(m.pc);
              return (
                <li key={m.slug} className={s.card}>
                  <GameCover image={imageOf(m)} title={m.title} lang={lang} index={i} />
                  <div className={s.body}>
                    <h3><Link href={localeHref(lang, gameHref(m.slug))}>{m.title}</Link></h3>
                    <p>{m.publisher}</p>
                    <PcPrice game={m.pc} t={t} />
                    <div className={s.badges}><span className={mb.ok ? "badge badge-ok" : "badge"}>{t.badges[mb.key]}</span></div>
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
