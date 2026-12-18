import type { Metadata } from "next";
import Link from "next/link";
import { GameBackdrop } from "@/components/GameBackdrop";
import { CountUp } from "@/components/CountUp";
import { RailControls } from "@/components/RailControls";
import { PLATFORMS, SOCIAL } from "@/data/site";
import { EDITIONS, EDITIONS_COUNT, FORMATS, SOURCES, SPOTLIGHT, STATS } from "@/data/home";
import { GameCover } from "@/components/GameCover";
import { gameHref, getEntry, imageOf, slugForTitle } from "@/lib/catalog";
import { ntThai } from "@/lib/nintendo-lang";
import { formatBaht } from "@/lib/money";
import { SITE_URL, absoluteUrl } from "@/lib/site";
import { alternatesFor, openGraphFor, formatDate, getDictionary, langOf, localeHref, type Locale } from "@/i18n";
import s from "./home.module.css";

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const lang = await langOf(params);
  return { alternates: alternatesFor(lang, "/"), openGraph: openGraphFor(lang, "/", getDictionary(lang).meta.siteTitle) };
}

export default async function Home({ params }: PageProps<"/[lang]">) {
  const lang = await langOf(params);
  return <HomeContent lang={lang} />;
}

// SOCIAL.facebook may still be the bare facebook.com placeholder: then it is not our page, so no sameAs
const hasFacebookPage = !/^https:\/\/www\.facebook\.com\/?$/.test(SOCIAL.facebook);

function HomeContent({ lang }: { lang: Locale }) {
  const t = getDictionary(lang);
  const h = t.home;
  const href = (p: string) => localeHref(lang, p);
  const CHIPS = [
    { label: h.chips.cartridge, href: href("/switch2?format=cartridge") },
    { label: h.chips.digital, href: href("/switch2?format=digital") },
    { label: h.chips.latest, href: href("/switch2?sort=latest") },
    { label: h.chips.editions, href: href("/editions") },
  ];
  const ld = JSON.stringify([
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Keykura",
      url: absoluteUrl(localeHref(lang, "/")),
      inLanguage: t.meta.htmlLang,
      potentialAction: {
        "@type": "SearchAction",
        target: `${absoluteUrl(localeHref(lang, "/games"))}?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Keykura",
      url: SITE_URL,
      logo: `${SITE_URL}/brand/keykura-logo-512.png`,
      sameAs: hasFacebookPage ? [SOCIAL.facebook] : [],
    },
  ]).replace(/</g, "\\u003c");
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      {/* 1. HERO */}
      <section className={s.hero}>
        <GameBackdrop />
        <div className={`container ${s.heroInner}`}>
          <span className={`eyebrow ${s.heroEyebrow}`}>{h.hero.eyebrow}</span>
          <h1 className={s.heroTitle}>
            {h.hero.titleBefore}<span className={s.heroRed}>{h.hero.titleRed}</span>
          </h1>
          <p className={s.heroSub}>
            {h.hero.sub}
          </p>
          <form action={href("/games")} method="get" className={s.searchBox} role="search">
            <label htmlFor="q" className="sr-only">{h.hero.searchLabel}</label>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input id="q" name="q" type="search" placeholder={h.hero.searchPlaceholder} autoComplete="off" />
            <button className="btn btn-primary" type="submit">{h.hero.searchButton}</button>
          </form>
          <div className={s.chips}>
            {CHIPS.map((c) => (
              <Link key={c.label} href={c.href} className={s.chip}>{c.label}</Link>
            ))}
          </div>
          <p className={s.heroHint} aria-hidden="true">{h.hero.hint}</p>
        </div>
      </section>

      {/* 2. STATS */}
      <section className={s.stats} aria-label={h.stats.aria}>
        <div className={`container ${s.statsGrid}`}>
          {STATS.map((st, i) => {
            const date = st.sources.map((k) => SOURCES[k].checked).sort().at(-1)!;
            return (
              <div key={st.id} className={`reveal ${s.stat}`} style={{ ["--i" as string]: i }} data-stat={st.id}>
                <strong><CountUp to={st.value} /></strong>
                <span>{h.stats.labels[st.id]}</span>
                <small>
                  {h.stats.from}{" "}
                  {st.sources.map((k, n) => (
                    <span key={k}>{n > 0 && ", "}<a href={SOURCES[k].url} target="_blank" rel="noopener">{SOURCES[k].name}</a></span>
                  ))}
                  {" · "}{formatDate(lang, date)}
                </small>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. FORMAT GUIDE */}
      <section className="section">
        <div className="container">
          <div className="section-head reveal">
            <span className="eyebrow">{h.formats.eyebrow}</span>
            <h2>{h.formats.title}</h2>
            <p>{h.formats.desc}</p>
          </div>
          <div className={s.formatGrid}>
            {FORMATS.map((f, i) => (
              <article key={f.code} className={`reveal ${s.formatCard}`} style={{ ["--i" as string]: i }}>
                <div className={`${s.formatIcon} ${s["tone_" + f.tone]}`} aria-hidden="true">{i + 1}</div>
                <h3>{h.formats.items[f.code].title}</h3>
                <p>{h.formats.items[f.code].desc}</p>
                <span className={`badge ${f.resell ? "badge-ok" : "badge-red"}`}>
                  {f.resell ? h.formats.resellYes : h.formats.resellNo}
                </span>
              </article>
            ))}
          </div>
          <div className="reveal" style={{ marginTop: 28 }}>
            <Link href={href("/guides/game-key-card")} className="btn btn-ghost">{h.formats.guideLink}</Link>
          </div>
        </div>
      </section>

      {/* 4. SPOTLIGHT RAIL */}
      <section className={`section ${s.soft}`}>
        <div className="container">
          <div className="section-head reveal">
            <span className="eyebrow">Nintendo Switch 2</span>
            <h2>{h.spotlight.title}</h2>
            <p>{h.spotlight.desc}</p>
          </div>
        </div>
        <RailControls className={s.rail} label={h.spotlight.railLabel}>
          {SPOTLIGHT.map((g, i) => (
            <article key={g.title} className={`reveal ${s.gameCard}`} style={{ ["--i" as string]: i % 4 }}>
              {(() => {
                const entry = getEntry(slugForTitle(g.title) ?? "");
                return <GameCover image={entry ? imageOf(entry) : null} title={g.title} lang={lang} index={i} ratio="4 / 3" />;
              })()}
              <div className={s.gameBody}>
                <h3>
                  {(() => {
                    const slug = slugForTitle(g.title);
                    return slug ? <Link href={href(gameHref(slug))}>{g.title}</Link> : g.title;
                  })()}
                </h3>
                <p>{g.publisher} · {h.spotlight.genres[g.genre] ?? g.genre}</p>
                <div className={s.badges}>
                  {g.formats.includes("cartridge") && <span className="badge badge-warn">{h.spotlight.cartridgePending}</span>}
                  {g.formats.includes("digital") && <span className="badge">{h.spotlight.download}</span>}
                  {!g.formats.includes("cartridge") && <span className="badge badge-red">{h.spotlight.noCartridge}</span>}
                  {(() => {
                    const thai = ntThai(slugForTitle(g.title) ?? "");
                    return thai === true ? <span className="badge badge-ok">{t.list.thaiBadge}</span> : thai === false ? <span className="badge">{t.list.noThaiBadge}</span> : null;
                  })()}
                </div>
              </div>
            </article>
          ))}
        </RailControls>
      </section>

      {/* 5. SWITCH 2 EDITION */}
      <section className="section">
        <div className="container">
          <div className="section-head reveal">
            <span className="eyebrow">Switch 2 Edition</span>
            <h2>{h.editions.title}</h2>
            <p>{h.editions.desc(EDITIONS_COUNT)}</p>
          </div>
          <div className={s.editionGrid}>
            <div className={`reveal ${s.editionCard} ${s.editionFree}`}>
              <h3>{h.editions.free}</h3>
              <ul>{EDITIONS.free.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
            <div className={`reveal ${s.editionCard}`} style={{ ["--i" as string]: 1 }}>
              <h3>{h.editions.paid}</h3>
              <ul>
                {EDITIONS.paid.map((p) => (
                  <li key={p.title}>
                    <span>{p.title}{p.note && <small> · {h.editions.notes[p.note] ?? p.note}</small>}</span>
                    <b>{formatBaht(p.thb)}</b>
                  </li>
                ))}
              </ul>
              <p className={s.fine}>
                {h.editions.priceNote} <a href={SOURCES.eshopTh.url} target="_blank" rel="noopener">Nintendo eShop {lang === "th" ? "ไทย" : "Thailand"}</a>
              </p>
            </div>
          </div>
          <div className="reveal" style={{ marginTop: 28 }}>
            <Link href={href("/editions")} className="btn btn-ghost">{h.editions.seeAll(EDITIONS_COUNT)}</Link>
          </div>
        </div>
      </section>

      {/* 6. PLATFORMS */}
      <section className={`section ${s.soft}`}>
        <div className="container">
          <div className="section-head reveal">
            <span className="eyebrow">{h.platforms.eyebrow}</span>
            <h2>{h.platforms.title}</h2>
          </div>
          <div className={s.platformGrid}>
            {PLATFORMS.map((p, i) => (
              <Link
                key={p.slug}
                href={p.slug === "ps5" ? href("/playstation") : p.slug === "pc" ? href("/pc") : p.slug === "xbox" ? href("/xbox") : p.ready ? href("/switch2") : "#"}
                aria-disabled={!p.ready}
                className={`reveal ${s.platform} ${p.ready ? "" : s.platformSoon}`}
                style={{ ["--i" as string]: i }}
              >
                <strong>{p.short}</strong>
                <span>{p.ready ? p.name : t.common.soon}</span>
              </Link>
            ))}
          </div>
          <p className="reveal" style={{ marginTop: 20 }}>
            <Link href={href("/compare")} className="btn btn-ghost">{t.cross.page.seeAll}</Link>
          </p>
        </div>
      </section>

      {/* 7. TRUST */}
      <section className="section">
        <div className="container">
          <div className="section-head reveal">
            <span className="eyebrow">{h.trust.eyebrow}</span>
            <h2>{h.trust.title}</h2>
            <p>{h.trust.desc}</p>
          </div>
          <ol className={s.steps}>
            {h.trust.steps.map((st, i) => (
              <li key={st.title} className={`reveal ${s.step}`} style={{ ["--i" as string]: i }}>
                <span className={s.stepNo}>{i + 1}</span>
                <h3>{st.title}</h3>
                <p>{st.desc}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 8. COMMUNITY / KAGI */}
      <section className={`section ${s.kagiSection}`}>
        <div className={`container ${s.kagi}`}>
          <div className={`reveal ${s.kagiText}`}>
            <span className="eyebrow">{h.kagi.eyebrow}</span>
            <h2>{h.kagi.title}</h2>
            <p>{h.kagi.desc}</p>
            <div className={s.kagiCta}>
              <a href={SOCIAL.facebook} className="btn btn-primary" target="_blank" rel="noopener">{h.kagi.follow}</a>
              <Link href={href("/about")} className="btn btn-ghost">{h.kagi.about}</Link>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={`reveal ${s.kagiImg}`} src="/brand/kagi.webp" alt={h.kagi.imgAlt} width={412} height={1024} loading="lazy" decoding="async" />
        </div>
      </section>
    </>
  );
}
