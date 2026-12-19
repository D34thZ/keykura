import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SITE_URL } from "@/lib/site";
import { alternatesFor, openGraphFor, fill, formatDate, getDictionary, langOf, localeHref, plain, type Locale } from "@/i18n";
import { CATALOG, type CatalogEntry, gameHref, getEntry, samePublisher, imageOf } from "@/lib/catalog";
import { ESHOP_TH_URL, PRICE_SOURCE_URL, formatUsd } from "@/lib/editions";
import { UpgradePrice } from "../../editions/UpgradePrice";
import { Ps5Detail } from "./Ps5Detail";
import { PcDetail } from "./PcDetail";
import { XboxDetail } from "./XboxDetail";
import { baht as xboxBaht, formatBaht as xboxFormat, hasGamePass as xboxHasPass, hasThai as xboxHasThai, xboxPublisher } from "@/lib/xbox";
import { formatBaht } from "@/lib/pc";
import { ThPrice } from "@/components/ThPrice";
import { eshopPriceStats } from "@/lib/eshop-history";
import { platformLabel, thaiBadges } from "@/lib/ps5";
import { PriceHistory } from "@/components/PriceHistoryChart";
import { NT_LANG_URL, languageName, ntLang } from "@/lib/nintendo-lang";
import { CrossPlatform } from "@/components/CrossPlatform";
import { groupForSlug } from "@/lib/cross-platform";
import { GameCover } from "@/components/GameCover";
import { GameMedia } from "@/components/GameMedia";
import s from "../games.module.css";

type NintendoEntry = Exclude<CatalogEntry, { kind: "ps5" | "pc" | "xbox" }>;

export function generateStaticParams() {
  return CATALOG.map((e) => ({ slug: e.slug }));
}

function releaseDate(e: NintendoEntry) {
  return e.kind === "game" ? e.game.releaseDateTh : e.edition.releaseDateTh;
}
function formatsOf(e: NintendoEntry) {
  return e.kind === "game" ? e.game.formats : e.edition.formats;
}
function displayTitle(e: NintendoEntry) {
  return e.kind === "game" ? e.title : e.edition.title;
}

export async function generateMetadata({ params }: PageProps<"/[lang]/games/[slug]">): Promise<Metadata> {
  const lang = await langOf(params);
  const { slug } = await params;
  const e = getEntry(slug);
  if (!e) return {};
  const dict = getDictionary(lang);
  const path = `/games/${e.slug}`;
  const alternates = alternatesFor(lang, path);
  if (e.kind === "ps5") {
    const g = e.ps5;
    const t = dict.ps5;
    const thai = thaiBadges(g).map((b) => t.badges[b.key]).join(" · ");
    return {
      title: { absolute: t.metaTitle(g.title, platformLabel(g)) },
      description: t.metaDesc({ title: g.title, publisher: g.publisher, date: formatDate(lang, g.releaseDate), platform: platformLabel(g), thai }),
      alternates,
      openGraph: openGraphFor(lang, path, t.ogTitle(g.title, platformLabel(g))),
    };
  }
  if (e.kind === "pc") {
    const g = e.pc;
    const t = dict.pc;
    const thai = g.thai.interface ? t.metaThai.interface : g.thai.audio ? t.metaThai.audio : t.metaThai.none;
    const price = g.price ? (g.price.free ? t.free : formatBaht(g.price.final)) : null;
    return {
      title: { absolute: t.metaTitle(g.title) },
      description: t.metaDesc({ title: g.title, publisher: e.publisher, thai, price }),
      alternates,
      openGraph: openGraphFor(lang, path, t.ogTitle(g.title)),
    };
  }
  if (e.kind === "xbox") {
    const g = e.xbox;
    const t = dict.xbox;
    const b = xboxBaht(g);
    const thai = xboxHasThai(g) ? t.metaThai.yes : g.thai.interface === null && g.thai.audio === null && g.thai.subtitles === null ? t.metaThai.unknown : t.metaThai.none;
    return {
      title: { absolute: t.metaTitle(g.title) },
      description: t.metaDesc({ title: g.title, publisher: xboxPublisher(g) || "Microsoft Store", thai, price: b === null ? null : b === 0 ? t.free : xboxFormat(b), pass: xboxHasPass(g) }),
      alternates,
      openGraph: openGraphFor(lang, path, t.ogTitle(g.title)),
    };
  }
  const d = dict.detail;
  const name = displayTitle(e);
  const parts = [d.metaBy(name, e.publisher)];
  const date = releaseDate(e);
  if (date) parts.push(d.metaReleased(formatDate(lang, date)));
  const f = formatsOf(e);
  const box = e.kind === "edition" ? d.metaBoxEdition : d.metaBoxGame;
  if (f.includes("cartridge") && f.includes("digital")) parts.push(d.metaBoth(box));
  else if (f.includes("cartridge")) parts.push(d.metaBoxOnly(box));
  else parts.push(d.metaDigitalOnly);
  return {
    title: { absolute: d.metaTitle(name) },
    description: parts.join(" · "),
    alternates,
    openGraph: openGraphFor(lang, path, d.metaOgTitle(name)),
  };
}

function HistoryNotes({ stats, lang, d }: { stats: ReturnType<typeof eshopPriceStats>; lang: Locale; d: ReturnType<typeof getDictionary>["detail"] }) {
  return (
    <>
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
    </>
  );
}

type SP = PageProps<"/[lang]/games/[slug]">["searchParams"];

async function Content({ slug, lang, searchParams }: { slug: string; lang: Locale; searchParams: SP }) {
  const e = getEntry(slug);
  if (!e) notFound();

  if (e.kind === "ps5") return <Ps5Detail lang={lang} game={e.ps5} more={samePublisher(e)} searchParams={searchParams} />;

  if (e.kind === "pc") return <PcDetail lang={lang} game={e.pc} more={samePublisher(e)} searchParams={searchParams} />;

  if (e.kind === "xbox") return <XboxDetail lang={lang} game={e.xbox} more={samePublisher(e)} searchParams={searchParams} />;

  const dict = getDictionary(lang);
  const d = dict.detail;
  const l = dict.list;

  const isEdition = e.kind === "edition";
  const name = displayTitle(e);
  const formats = formatsOf(e);
  const date = releaseDate(e);
  const bundle = e.kind === "game" ? e.game.bundle === true : e.edition.bundle;
  const edition = e.kind === "edition" ? e.edition : null;
  const price = edition?.price ?? null;
  const platform = isEdition ? d.platformEdition : d.platformGame;
  const listHref = isEdition ? "/editions" : "/switch2";
  const listLabel = isEdition ? d.editionsCrumb : d.switch2Crumb;
  const srcUrl = e.kind === "game" ? e.game.sourceUrl : e.edition.sourceUrl;
  const srcChecked = e.kind === "game" ? e.game.checkedAt : e.edition.checkedAt;
  const more = samePublisher(e).filter((m): m is NintendoEntry => m.kind !== "ps5" && m.kind !== "pc" && m.kind !== "xbox");

  const game = e.kind === "game" ? e.game : null;
  const listT = plain(l);
  const stats = game ? eshopPriceStats(game.thNsuid) : null;
  const gameStats = edition ? eshopPriceStats(edition.titleNsuid) : null;
  const upgradeStats = edition ? eshopPriceStats(edition.upgradeNsuid) : null;
  const hasAnyPrice = game ? !!game.thPrice : !!(edition?.thPrice || edition?.gamePrice);

  const nt = ntLang(e.slug);

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: e.title,
    publisher: e.publisher,
    gamePlatform: d.platformGame,
    datePublished: date,
    inLanguage: lang,
    url: `${SITE_URL}${localeHref(lang, gameHref(e.slug))}`,
  };
  // publisher must be an Organization object for schema.org
  if (game?.thPrice) {
    const availability =
      game.thSalesStatus === "sales_termination" ? "https://schema.org/Discontinued"
      : game.thSalesStatus === "pre_order" ? "https://schema.org/PreOrder"
      : "https://schema.org/InStock";
    jsonLd.offers = {
      "@type": "Offer",
      price: game.thPrice.kind === "free" ? 0 : game.thPrice.amount,
      priceCurrency: "THB",
      availability,
      url: game.thPageUrl ?? game.sourceUrl,
    };
  }
  const ld = JSON.stringify({ ...jsonLd, publisher: { "@type": "Organization", name: e.publisher } }).replace(/</g, "\\u003c");

  return (
    <section className={`container ${s.page}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      <nav aria-label={d.crumbsAria} className={s.crumbs}>
        <ol>
          <li><Link href={localeHref(lang, "/")}>{d.home}</Link></li>
          <li><Link href={localeHref(lang, listHref)}>{listLabel}</Link></li>
          <li aria-current="page">{name}</li>
        </ol>
      </nav>

      <span className="eyebrow">{platform}</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em", overflowWrap: "anywhere" }}>{name}</h1>
      <div className={s.meta}>
        <p>{d.publisher}: {e.publisher}</p>
        <p>
          {d.releasedTh}: <time dateTime={date}>{formatDate(lang, date)}</time>
        </p>
        <p>{d.platform}: {platform}</p>
      </div>

      <GameCover image={imageOf(e)} title={name} lang={lang} size="hero" priority />

      <GameMedia slug={e.slug} title={name} lang={lang} />
      <div className={s.detail}>
        <div className={s.panel}>
          <h2>{d.soldTh}</h2>
          <ul className={s.rows}>
            {formats.includes("cartridge") ? (
              <li className={s.row}>
                <div className={s.badges}><span className="badge badge-warn">{isEdition ? d.editionBoxLabel : d.cartridgeLabel} · {d.pendingFullOrKey}</span></div>
                <p className={s.note}>{d.cartridgeNote}</p>
              </li>
            ) : (
              <li className={s.row}>
                <div className={s.badges}><span className="badge badge-red">{isEdition ? d.noEditionBoxTh : d.noCartridgeTh} ({d.perNtPage})</span></div>
              </li>
            )}
            {formats.includes("digital") && (
              <li className={s.row}>
                <div className={s.badges}><span className="badge">{d.eshopDownload}</span></div>
              </li>
            )}
            {bundle && (
              <li className={s.row}>
                <div className={s.badges}><span className="badge">{d.bundle}</span></div>
              </li>
            )}
          </ul>
        </div>

        {game && (
          <div className={s.panel}>
            <h2>{d.eshopPriceHeading}</h2>
            <ThPrice price={game.thPrice} lang={lang} t={listT} showUntil />
            {game.thPrice && game.thPriceDate ? (
              <>
                <p className={s.note}>
                  {d.upgradeThAsOf} <time dateTime={game.thPriceDate}>{formatDate(lang, game.thPriceDate)}</time>
                  {" · "}<a href={game.thPageUrl ?? game.thSourceUrl ?? ESHOP_TH_URL} target="_blank" rel="noopener">{d.upgradeThSource}</a>
                  {" · "}{d.priceMayChange}
                </p>
                <p className={s.note}>{d.eshopPriceDigitalNote}</p>
                <HistoryNotes stats={stats!} lang={lang} d={d} />
                <PriceHistory lang={lang} source="eshop" id={game!.thNsuid} path={gameHref(e.slug)} anchor="price-history" searchParams={searchParams} />
              </>
            ) : (
              <p className={s.note}>{d.unconfirmed}</p>
            )}
          </div>
        )}

        {isEdition && edition && (
          <div className={s.panel}>
            <h2>{d.upgradeHeading}</h2>
            <UpgradePrice price={edition.thPrice} lang={lang} t={plain(dict.editionsPage)} />
            {edition.thPrice && edition.thCheckedAt && (
              <p className={s.note}>
                {d.upgradeThAsOf} <time dateTime={edition.thCheckedAt}>{formatDate(lang, edition.thCheckedAt)}</time>
                {" · "}<a href={edition.thSourceUrl ?? edition.thPageUrl ?? ESHOP_TH_URL} target="_blank" rel="noopener">{d.upgradeThSource}</a>
              </p>
            )}
            <HistoryNotes stats={upgradeStats!} lang={lang} d={d} />
            <PriceHistory lang={lang} source="eshop" id={edition.upgradeNsuid} path={gameHref(e.slug)} anchor="price-history-upgrade" heading="headingUpgrade" searchParams={searchParams} />
            {edition.gamePrice && (
              <div style={{ marginTop: "16px" }}>
                <h3 className={s.note} style={{ fontWeight: 600 }}>{d.gamePriceEdition}</h3>
                <ThPrice price={edition.gamePrice} lang={lang} t={listT} showUntil />
                <p className={s.note}>{d.eshopPriceDigitalNote}</p>
                <HistoryNotes stats={gameStats!} lang={lang} d={d} />
                <PriceHistory lang={lang} source="eshop" id={edition.titleNsuid} path={gameHref(e.slug)} anchor="price-history-game" heading="headingGame" searchParams={searchParams} />
              </div>
            )}
            {price?.freeWith && (
              <p className={s.note}>{fill(dict.editionsPage.freeFor, { what: price.freeWith })} · {d.upgradeFreeWithNote}</p>
            )}
            {price?.upgrade.kind === "paid" && (
              <p className={s.note} style={{ fontSize: "0.85em" }}>
                {d.upgradeUsRef}: {formatUsd(price.upgrade.amount)} USD · {d.upgradeUsRefNote}
              </p>
            )}
            <p style={{ marginTop: "12px" }}>{d.upgradeHow}</p>
          </div>
        )}

        <div className={s.panel}>
          <h2>{d.thaiHeading}</h2>
          <div className={s.badges}>
            {nt?.any === true ? (
              <span className="badge badge-ok">{l.thaiBadge}</span>
            ) : nt?.any === false ? (
              <span className="badge">{l.noThaiBadge}</span>
            ) : (
              <span className="badge badge-warn">{d.thaiNtUnknown}</span>
            )}
          </div>
          {nt?.any === true && <p className={s.note}>{d.thaiNtAny}</p>}
          {nt?.any === false && <p className={s.note}>{d.thaiNtNo}</p>}
          {nt?.codes && (
            <details className={s.note}>
              <summary>{d.ntLangAll} ({nt.codes.length})</summary>
              <ul>
                {nt.codes.map((c) => (
                  <li key={c}>{languageName(c, lang)} <span lang="en">({d.ntLangCodes}: <code>{c}</code>)</span></li>
                ))}
              </ul>
            </details>
          )}
          {nt && (
            <p className={s.note}>
              <a href={NT_LANG_URL} target="_blank" rel="noopener">{d.ntLangSource}</a> · {d.lastChecked}{" "}
              <time dateTime={nt.checkedAt}>{formatDate(lang, nt.checkedAt)}</time>
            </p>
          )}
        </div>

        <div className={s.panel}>
          <h2>{d.noDataHeading}</h2>
          <ul className={s.unknown}>
            {[...(hasAnyPrice ? [] : [d.priceTh]), d.genre].map((k) => (
              <li key={k}><span>{k}</span><span className="badge">{d.unconfirmed}</span></li>
            ))}
          </ul>
        </div>

        <div className={s.panel}>
          <h2>{d.sources}</h2>
          <ul className={s.srcList}>
            <li>
              <a href={srcUrl} target="_blank" rel="noopener">{isEdition ? d.ntSourceEdition : d.ntSource}</a> · {d.lastChecked}{" "}
              <time dateTime={srcChecked}>{formatDate(lang, srcChecked)}</time>
            </li>
            {game?.thPrice && game.thPriceDate && (
              <li>
                <a href={game.thPageUrl ?? ESHOP_TH_URL} target="_blank" rel="noopener">{d.eshopSource}</a> · {d.lastChecked}{" "}
                <time dateTime={game.thPriceDate}>{formatDate(lang, game.thPriceDate)}</time>
              </li>
            )}
            {edition?.thCheckedAt && (
              <li>
                <a href={edition.thPageUrl ?? ESHOP_TH_URL} target="_blank" rel="noopener">{d.thSource}</a> · {d.lastChecked}{" "}
                <time dateTime={edition.thCheckedAt}>{formatDate(lang, edition.thCheckedAt)}</time>
              </li>
            )}
            {price && (
              <li>
                <a href={price.sourceUrl || PRICE_SOURCE_URL} target="_blank" rel="noopener">{d.usSource} ({price.sourceTitle})</a> · {d.lastChecked}{" "}
                <time dateTime={price.checkedAt}>{formatDate(lang, price.checkedAt)}</time>
              </li>
            )}
          </ul>
        </div>

        <p><Link className={s.report} href={localeHref(lang, "/about#report")}>{d.reportLink}</Link></p>
      </div>

      <CrossPlatform group={groupForSlug(e.slug)} currentSlug={e.slug} lang={lang} />

      {more.length > 0 && (
        <div className={s.more}>
          <h2>{d.more}</h2>
          <ul className={s.grid}>
            {more.map((m, i) => {
              const mf = formatsOf(m);
              return (
                <li key={m.slug} className={s.card}>
                  <GameCover image={imageOf(m)} title={displayTitle(m)} lang={lang} index={i} />
                  <div className={s.body}>
                    <h3><Link href={localeHref(lang, gameHref(m.slug))}>{displayTitle(m)}</Link></h3>
                    <p>{m.publisher}{m.kind === "edition" ? ` · ${l.editionTag}` : ""}</p>
                    <div className={s.badges}>
                      {mf.includes("cartridge") ? <span className="badge badge-warn">{l.cartridgePending}</span> : <span className="badge badge-red">{l.noCartridge}</span>}
                      {mf.includes("digital") && <span className="badge">{l.download}</span>}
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

export default async function Page({ params, searchParams }: PageProps<"/[lang]/games/[slug]">) {
  const lang = await langOf(params);
  const { slug } = await params;
  return <Content slug={slug} lang={lang} searchParams={searchParams} />;
}
