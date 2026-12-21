import Link from "next/link";
import { SITE_URL } from "@/lib/site";
import { gameHref, imageOf } from "@/lib/catalog";
import { ThPrice } from "@/components/ThPrice";
import { formatBaht } from "@/lib/money";
import { psStorePriceStats } from "@/lib/psstore-history";
import type { CatalogEntry } from "@/lib/catalog";
import { fill, formatDate, getDictionary, localeHref, type Locale } from "@/i18n";
import { type Ps5Game, platformLabel, psPrice, sonyDisc, thaiBadges } from "@/lib/ps5";
import { PriceHistory } from "@/components/PriceHistoryChart";
import { CrossPlatform } from "@/components/CrossPlatform";
import { groupForSlug } from "@/lib/cross-platform";
import { GameCover } from "@/components/GameCover";
import { GameMedia } from "@/components/GameMedia";
import s from "../games.module.css";


function ThaiRow({ label, value, d }: { label: string; value: boolean | null; d: { yes: string; no: string; unconfirmed: string } }) {
  const [text, cls] = value === true ? [d.yes, "badge badge-ok"] : value === false ? [d.no, "badge"] : [d.unconfirmed, "badge badge-warn"];
  return (
    <li><span>{label}</span><span className={cls}>{text}</span></li>
  );
}

export function Ps5Detail({ game: g, more, lang, searchParams }: { game: Ps5Game; more: CatalogEntry[]; lang: Locale; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const dict = getDictionary(lang);
  const d = dict.detail;
  const p = dict.ps5;
  const l = dict.list;
  const price = psPrice(g.slug);
  const main = price?.main ?? null;
  const disc = sonyDisc(g.slug);
  const stats = psStorePriceStats(main?.productId ?? null);
  const platforms = g.platforms.includes("PS4") ? ["PlayStation 5", "PlayStation 4"] : ["PlayStation 5"];
  const ld = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: g.title,
    publisher: { "@type": "Organization", name: g.publisher },
    gamePlatform: platforms,
    datePublished: g.releaseDate,
    inLanguage: lang,
    url: `${SITE_URL}${localeHref(lang, gameHref(g.slug))}`,
    ...(main?.price && {
      offers: {
        "@type": "Offer",
        priceCurrency: "THB",
        price: main.price.kind === "free" ? 0 : main.price.amount,
        ...(price?.storeUrl && { url: price.storeUrl }),
      },
    }),
  }).replace(/</g, "\\u003c");

  return (
    <section className={`container ${s.page}`} data-platform="playstation">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      <nav aria-label={d.crumbsAria} className={s.crumbs}>
        <ol>
          <li><Link href={localeHref(lang, "/")}>{d.home}</Link></li>
          <li><Link href={localeHref(lang, "/playstation")}>{d.ps5Games}</Link></li>
          <li aria-current="page">{g.title}</li>
        </ol>
      </nav>

      <span className="eyebrow">{g.platforms.join(" · ")}</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em", overflowWrap: "anywhere" }}>{g.title}</h1>
      <div className={s.meta}>
        <p>{d.publisher}: {g.publisher}</p>
        <p>
          {d.released}: <time dateTime={g.releaseDate}>{formatDate(lang, g.releaseDate)}</time>
        </p>
        <p>{d.platform}: {platformLabel(g)}</p>
      </div>

      <GameCover image={g.image} title={g.title} lang={lang} size="hero" priority />

      <GameMedia slug={g.slug} title={g.title} lang={lang} />
      <div className={s.detail}>
        <div className={s.panel}>
          <h2>{d.thaiHeading}</h2>
          <ul className={s.unknown}>
            <ThaiRow label={d.thaiText} value={g.thai.text} d={d} />
            <ThaiRow label={d.thaiVoice} value={g.thai.voice} d={d} />
          </ul>
          <div className={s.badges}>
            {thaiBadges(g).map((b) => <span key={b.key} className={b.tone === "ok" ? "badge badge-ok" : b.tone === "unknown" ? "badge badge-warn" : "badge"}>{p.badges[b.key]}</span>)}
          </div>
          {g.thaiVersion && (
            <p className={s.note}>
              {d.ps5ThaiVersionNote} <strong>{g.productName}</strong>
            </p>
          )}
          {g.languagesRaw && (
            <details className={s.details}>
              <summary>{d.languagesRaw}</summary>
              <p>{g.languagesRaw}</p>
            </details>
          )}
        </div>

        <div className={s.panel}>
          <h2>{d.soldTh}</h2>
          <ul className={s.unknown}>
            <li>
              <span>{d.disc}</span>
              <span className="badge badge-warn">{disc ? dict.status.pending : d.unconfirmed}</span>
            </li>
            <li><span>{d.digital}</span><span className="badge badge-warn">{d.unconfirmed}</span></li>
          </ul>
          {disc && (
            <p className={s.note}>
              {disc.modelCode ? fill(d.sonySellsCode, { code: disc.modelCode }) : d.sonySellsNoCode} · {d.sonyDiscNote}
            </p>
          )}
          <p className={s.note}>{d.ps5SoldNote}</p>
        </div>

        <div className={s.panel}>
          <h2>{d.psPriceHeading}</h2>
          {main ? (
            <>
              <ThPrice price={main.price} lang={lang} t={l} showUntil />
              <p className={s.note}>{main.name} · {main.platforms.join(" / ")}</p>
              {price!.psPlus.map((tier) => (
                <div key={tier} className={s.badges}><span className="badge badge-ok">{fill(d.psPlusIncluded, { tier })}</span></div>
              ))}
              {price!.others.length > 0 && (
                <details className={s.details}>
                  <summary>{fill(d.psOtherEditions, { n: price!.others.length })}</summary>
                  <ul className={s.unknown}>
                    {price!.others.map((e) => (
                      <li key={e.productId}>
                        <span>{e.name} · {e.platforms.join(" / ")}</span>
                        <ThPrice price={e.price} lang={lang} t={l} />
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <p className={s.note}>{d.psPriceAsOf} <time dateTime={price!.priceDate}>{formatDate(lang, price!.priceDate)}</time> · {d.priceMayChange}</p>
              <p className={s.note}>{d.psDownloadNote}</p>
              {price!.onlinePsPlusRequired && <p className={s.note}>{d.psOnlinePlusNote}</p>}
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
              <PriceHistory lang={lang} source="psstore" id={main?.productId} path={gameHref(g.slug)} anchor="price-history" searchParams={searchParams} />
              {price!.storeUrl && (
                <p className={s.note}><a className={s.link} href={price!.storeUrl} target="_blank" rel="noopener">{d.psSource}</a></p>
              )}
            </>
          ) : (
            <>
              <p className={s.price}>{l.priceUnconfirmed}</p>
              <p className={s.note}>{price && price.status === "ambiguous" ? d.psAmbiguousNote : d.psNoPriceNote}</p>
            </>
          )}
        </div>

        {price && price.addons.length > 0 && (
          <div className={s.panel}>
            <h2>{d.psAddonsHeading}</h2>
            <p className={s.note}>{d.psAddonsNote}</p>
            <ul className={s.unknown}>
              {price.addons.map((a, i) => (
                <li key={a.productId}>
                  <div style={{ inlineSize: "min(100%, 12rem)" }}>
                    <GameCover image={a.cover} title={a.name} lang={lang} index={i} />
                  </div>
                  <span>{a.name} · {a.platforms.join(" / ")}</span>
                  <ThPrice price={a.price} lang={lang} t={l} showUntil />
                  <a className={s.link} href={a.url} target="_blank" rel="noopener">{d.psAddonLink}</a>
                </li>
              ))}
            </ul>
            <p className={s.note}>{d.psPriceAsOf} <time dateTime={price.priceDate}>{formatDate(lang, price.priceDate)}</time> · {d.priceMayChange}</p>
          </div>
        )}

        {disc && (
          <div className={s.panel}>
            <h2>{d.sonyHeading}</h2>
            <p><strong>{disc.productName}</strong></p>
            {disc.modelCode && <p className={s.note}>{d.sonyModel}: {disc.modelCode}</p>}
            {disc.price && disc.price.currency === "THB" ? (
              <>
                <p className={s.price}><strong>{formatBaht(disc.price.amount)}</strong></p>
                <p className={s.note}>{lang === "th" && disc.price.note ? disc.price.note : d.sonyPriceNote}</p>
                {disc.soldOut !== null && (
                  <div className={s.badges}>
                    <span className={disc.soldOut ? "badge badge-warn" : "badge badge-ok"}>{disc.soldOut ? d.sonySoldOut : d.sonyInStock}</span>
                  </div>
                )}
              </>
            ) : (
              <>
                <p className={s.price}>{d.unconfirmed}</p>
                <p className={s.note}>{d.sonyNoPriceNote}</p>
              </>
            )}
            <p className={s.note}>
              {d.sonyAsOf} <time dateTime={disc.checkedAt}>{formatDate(lang, disc.checkedAt)}</time> ·{" "}
              <a className={s.link} href={disc.url} target="_blank" rel="noopener">{d.sonyLink}</a>
            </p>
          </div>
        )}

        <div className={s.panel}>
          <h2>{d.noDataHeading}</h2>
          <ul className={s.unknown}>
            {[...(main ? [] : [d.priceTh]), d.genre].map((k) => (
              <li key={k}><span>{k}</span><span className="badge">{d.unconfirmed}</span></li>
            ))}
          </ul>
        </div>

        <div className={s.panel}>
          <h2>{d.sources}</h2>
          <ul className={s.srcList}>
            <li>
              <a className={s.link} href={g.sourceUrl} target="_blank" rel="noopener">PlayStation Thailand – {g.title}</a> · {d.lastChecked}{" "}
              <time dateTime={g.checkedAt}>{formatDate(lang, g.checkedAt)}</time>
            </li>
            {price?.storeUrl && main && (
              <li>
                <a className={s.link} href={price.storeUrl} target="_blank" rel="noopener">{d.psSource}</a> · {d.lastChecked}{" "}
                <time dateTime={price.priceDate}>{formatDate(lang, price.priceDate)}</time>
              </li>
            )}
            {disc && (
              <li>
                <a className={s.link} href={disc.url} target="_blank" rel="noopener">{d.sonyLink}</a> · {d.lastChecked}{" "}
                <time dateTime={disc.checkedAt}>{formatDate(lang, disc.checkedAt)}</time>
              </li>
            )}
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
              if (m.kind !== "ps5") return null;
              return (
                <li key={m.slug} className={s.card}>
                  <GameCover image={imageOf(m)} title={m.title} lang={lang} index={i} />
                  <div className={s.body}>
                    <h3><Link href={localeHref(lang, gameHref(m.slug))}>{m.title}</Link></h3>
                    <p>{m.publisher}</p>
                    <div className={s.badges}>
                      <span className="badge badge-red">{platformLabel(m.ps5)}</span>
                      {thaiBadges(m.ps5).map((b) => <span key={b.key} className={b.tone === "ok" ? "badge badge-ok" : b.tone === "unknown" ? "badge badge-warn" : "badge"}>{p.badges[b.key]}</span>)}
                    </div>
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
