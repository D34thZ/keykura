import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import type { CatalogEntry } from "@/lib/catalog";
import { formatDate, getDictionary, localeHref, type Locale } from "@/i18n";
import { type Ps5Game, platformLabel, thaiBadges } from "@/lib/ps5";
import s from "../games.module.css";

const SITE = "https://keykura.com";

function ThaiRow({ label, value, d }: { label: string; value: boolean | null; d: { yes: string; no: string; unconfirmed: string } }) {
  const [text, cls] = value === true ? [d.yes, "badge badge-ok"] : value === false ? [d.no, "badge"] : [d.unconfirmed, "badge badge-warn"];
  return (
    <li><span>{label}</span><span className={cls}>{text}</span></li>
  );
}

export function Ps5Detail({ game: g, more, lang }: { game: Ps5Game; more: CatalogEntry[]; lang: Locale }) {
  const dict = getDictionary(lang);
  const d = dict.detail;
  const p = dict.ps5;
  const platforms = g.platforms.includes("PS4") ? ["PlayStation 5", "PlayStation 4"] : ["PlayStation 5"];
  const ld = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: g.title,
    publisher: { "@type": "Organization", name: g.publisher },
    gamePlatform: platforms,
    datePublished: g.releaseDate,
    inLanguage: lang,
    url: `${SITE}${localeHref(lang, gameHref(g.slug))}`,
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
            <li><span>{d.disc}</span><span className="badge badge-warn">{d.unconfirmed}</span></li>
            <li><span>{d.digital}</span><span className="badge badge-warn">{d.unconfirmed}</span></li>
          </ul>
          <p className={s.note}>{d.ps5SoldNote}</p>
        </div>

        <div className={s.panel}>
          <h2>{d.noDataHeading}</h2>
          <ul className={s.unknown}>
            {[d.priceTh, d.genre].map((k) => (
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
          </ul>
        </div>

        <p><Link className={s.report} href={localeHref(lang, "/about#report")}>{d.reportLink}</Link></p>
      </div>

      {more.length > 0 && (
        <div className={s.more}>
          <h2>{d.more}</h2>
          <ul className={s.grid}>
            {more.map((m, i) => {
              if (m.kind !== "ps5") return null;
              const initials = m.title.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
              return (
                <li key={m.slug} className={s.card}>
                  <div className={s.cover} aria-hidden="true" style={{ ["--h" as string]: (i * 47) % 360 }}><span>{initials}</span></div>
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
