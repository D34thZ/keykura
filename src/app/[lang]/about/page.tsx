import type { Metadata } from "next";
import Image from "next/image";
import { SOURCES } from "@/data/home";
import { SOCIAL } from "@/data/site";
import { alternatesFor, openGraphFor, formatDate, getDictionary, langOf, type Locale } from "@/i18n";
import s from "./about.module.css";

export async function generateMetadata({ params }: PageProps<"/[lang]/about">): Promise<Metadata> {
  const lang = await langOf(params);
  const t = getDictionary(lang).about;
  return { title: t.title, description: t.description, alternates: alternatesFor(lang, "/about"), openGraph: openGraphFor(lang, "/about") };
}

// SOCIAL.facebook is still the bare facebook.com placeholder until the page username is set
const hasFacebookPage = !/^https:\/\/www\.facebook\.com\/?$/.test(SOCIAL.facebook);

export default async function Page({ params }: PageProps<"/[lang]/about">) {
  const lang = await langOf(params);
  return <AboutContent lang={lang} />;
}

function AboutContent({ lang }: { lang: Locale }) {
  const t = getDictionary(lang);
  const a = t.about;
  const LEVELS = [
    { cls: "badge-ok", label: t.status.verified, desc: a.levels.verified },
    { cls: "badge-warn", label: t.status.pending, desc: a.levels.pending },
    { cls: "", label: t.status.unconfirmed, desc: a.levels.unconfirmed },
  ];
  return (
    <div className={`container ${s.page}`}>
      <section className={`${s.sec} ${s.intro}`} aria-labelledby="what">
        <div>
          <span className="eyebrow">{a.eyebrow}</span>
          <h1 id="what" style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>{a.h1}</h1>
          <p>{a.intro}</p>
        </div>
        <Image className={s.kagi} src="/brand/kagi.webp" alt={a.kagiAlt} width={412} height={1024} />
      </section>

      <section className={s.sec} aria-labelledby="verify">
        <h2 id="verify">{a.verifyTitle}</h2>
        <p>{a.verifyIntro}</p>
        <ul className={s.levels}>
          {LEVELS.map((l) => (
            <li key={l.label}>
              <span className={`badge ${l.cls}`}>{l.label}</span>
              <p>{l.desc}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className={s.sec} aria-labelledby="sources">
        <h2 id="sources">{a.sourcesTitle}</h2>
        <ul className={s.sources}>
          {Object.entries(SOURCES).map(([key, src]) => (
            <li key={src.url}>
              <a href={src.url} target="_blank" rel="noopener">{t.sources[key as keyof typeof t.sources]}</a>
              <span>{a.lastChecked} <time dateTime={src.checked}>{formatDate(lang, src.checked)}</time></span>
            </li>
          ))}
        </ul>
      </section>

      <section className={s.sec} id="report" aria-labelledby="report-h">
        <h2 id="report-h">{a.reportTitle}</h2>
        <p>{a.reportIntro}</p>
        <form className={s.form} autoComplete="off">
          <div className={s.field}>
            <label htmlFor="r-game">{a.form.game}</label>
            <input id="r-game" name="game" type="text" />
          </div>
          <div className={s.field}>
            <label htmlFor="r-wrong">{a.form.wrong}</label>
            <textarea id="r-wrong" name="wrong" />
          </div>
          <div className={s.field}>
            <label htmlFor="r-right">{a.form.right}</label>
            <textarea id="r-right" name="right" />
          </div>
          <div className={s.submit}>
            <button type="submit" className="btn btn-primary" disabled aria-describedby="r-note">{a.form.submit}</button>
            <p id="r-note" className={s.note}>{a.form.soon}</p>
          </div>
        </form>
        {hasFacebookPage ? (
          <p>
            {a.fbLead}{" "}
            <a className={s.fb} href={SOCIAL.facebook} target="_blank" rel="noopener">{a.fbLink}</a>
          </p>
        ) : (
          <p>{a.fbSearch}</p>
        )}
      </section>

      <section className={s.sec} id="covers" aria-labelledby="covers-h">
        <h2 id="covers-h">{a.coversTitle}</h2>
        <p>{a.covers}</p>
        <p>
          {a.coversRemove}
          {hasFacebookPage && (
            <>
              {" "}
              <a className={s.fb} href={SOCIAL.facebook} target="_blank" rel="noopener">{a.fbLink}</a>
            </>
          )}
        </p>
      </section>

      <section className={s.sec} aria-labelledby="disclaimer">
        <h2 id="disclaimer">{a.disclaimerTitle}</h2>
        <p>{a.disclaimer}</p>
      </section>
    </div>
  );
}
