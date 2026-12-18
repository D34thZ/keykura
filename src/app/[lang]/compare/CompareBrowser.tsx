"use client";

import Link from "next/link";
import { useState } from "react";
import { fill } from "@/i18n/format";
import { localeHref, type Locale } from "@/i18n/config";
import { formatBaht } from "@/lib/money";
import { GameCover } from "@/components/GameCover";
import { imageFromUrl } from "@/lib/cover";
import s from "../games/games.module.css";

export type CompareRow = {
  key: string;
  title: string;
  search: string; // normalized title
  image?: string; // cover URL of the first platform entry that has one (allowlisted store CDN)
  entries: { platform: "switch2" | "ps5" | "pc" | "xbox"; slug: string; baht: number | null; cheapest: boolean }[];
};

type Labels = {
  platforms: Record<"switch2" | "ps5" | "pc" | "xbox", string>;
  unconfirmed: string; free: string; cheapest: string;
  search: string; placeholder: string; count: string; empty: string;
};

export function CompareBrowser({ lang, rows, labels: t }: { lang: Locale; rows: CompareRow[]; labels: Labels }) {
  const [text, setText] = useState("");
  const needle = text.trim().toLowerCase();
  const shown = needle ? rows.filter((r) => r.search.includes(needle)) : rows;
  return (
    <>
      <div className={s.tools}>
        <form className={s.search} role="search" onSubmit={(e) => e.preventDefault()}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <label htmlFor="compare-q" className="sr-only">{t.search}</label>
          <input id="compare-q" type="search" value={text} placeholder={t.placeholder} autoComplete="off" onChange={(e) => setText(e.target.value)} />
        </form>
      </div>
      <p className={s.count} aria-live="polite" role="status">{fill(t.count, { n: shown.length })}</p>
      {shown.length ? (
        <ul className={s.crossList}>
          {shown.map((r, i) => (
            <li key={r.key} className={s.crossCard} data-testid="compare-row">
              <div className={s.crossCover}><GameCover image={imageFromUrl(r.image)} title={r.title} lang={lang} index={i} /></div>
              <h2>{r.title}</h2>
              <ul>
                {r.entries.map((e) => (
                  <li key={e.slug}>
                    <Link href={localeHref(lang, `/games/${e.slug}`)}>
                      <span>{t.platforms[e.platform]}</span>
                      <span>
                        {e.baht == null ? (
                          <span className="badge badge-warn">{t.unconfirmed}</span>
                        ) : (
                          <strong>{e.baht === 0 ? t.free : formatBaht(e.baht)}</strong>
                        )}
                        {e.cheapest && <> <span className="badge badge-ok">{t.cheapest}</span></>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      ) : (
        <div className={s.empty}><p>{t.empty}</p></div>
      )}
    </>
  );
}
