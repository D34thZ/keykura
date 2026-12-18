"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { GAMES, filterGames, parseFormat, parseSort, type FormatFilter, type SortKey } from "@/lib/games";
import { GameCard } from "./GameCard";
import { fill } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { Dictionary, Plain } from "@/i18n";
import s from "../games/games.module.css";

type Props = { lang: Locale; l: Dictionary["list"]; t: Plain<Dictionary["games"]>; cross: Record<string, string>; thai: Record<string, "y" | "n"> };

export function GamesBrowser({ lang, l, t, cross, thai }: Props) {
  const FORMATS: [FormatFilter, string][] = [
    ["all", t.formats.all],
    ["cartridge", t.formats.cartridge],
    ["digital", t.formats.digital],
  ];
  const SORTS: [SortKey, string][] = [
    ["latest", t.sorts.latest],
    ["title", t.sorts.title],
    ["price", t.sorts.price],
  ];
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const format = parseFormat(params.get("format"));
  const sort = parseSort(params.get("sort"));
  const sale = params.get("sale") === "1";
  const thaiOnly = params.get("thai") === "1";

  // keep the typed text locally so the caret never jumps; re-sync when the URL changes (back button, clear)
  const [text, setText] = useState(q);
  const [seenQ, setSeenQ] = useState(q);
  if (q !== seenQ) {
    setSeenQ(q);
    setText(q);
  }

  const results = useMemo(
    () => filterGames(GAMES, q, format, sort, sale).filter((g) => !thaiOnly || thai[g.slug] === "y"),
    [q, format, sort, sale, thaiOnly, thai],
  );

  function go(next: { q?: string; format?: FormatFilter; sort?: SortKey; sale?: boolean; thai?: boolean }, mode: "push" | "replace") {
    const p = new URLSearchParams();
    const nq = (next.q ?? q).trim();
    const nf = next.format ?? format;
    const ns = next.sort ?? sort;
    if (nq) p.set("q", nq);
    if (nf !== "all") p.set("format", nf);
    if (ns !== "latest") p.set("sort", ns);
    if (next.sale ?? sale) p.set("sale", "1");
    if (next.thai ?? thaiOnly) p.set("thai", "1");
    const qs = p.toString();
    const url = qs ? `${pathname}?${qs}` : pathname;
    if (mode === "push") router.push(url, { scroll: false });
    else router.replace(url, { scroll: false });
  }

  return (
    <>
      <div className={s.tools}>
        <form className={s.search} role="search" onSubmit={(e) => { e.preventDefault(); go({ q: text }, "replace"); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <label htmlFor="games-q" className="sr-only">{l.searchLabel}</label>
          <input
            id="games-q"
            type="search"
            value={text}
            placeholder={t.placeholder}
            autoComplete="off"
            onChange={(e) => { setText(e.target.value); go({ q: e.target.value }, "replace"); }}
          />
        </form>
        <div className={s.groups}>
          <fieldset className={s.group}>
            <legend>{t.formatLegend}</legend>
            {FORMATS.map(([v, label]) => (
              <button key={v} type="button" className={s.chip} aria-pressed={format === v} onClick={() => go({ format: v }, "push")}>
                {label}
              </button>
            ))}
          </fieldset>
          <fieldset className={s.group}>
            <legend>{t.saleLegend}</legend>
            <button type="button" className={s.chip} aria-pressed={sale} onClick={() => go({ sale: !sale }, "push")}>
              {t.saleOnly}
            </button>
          </fieldset>
          <fieldset className={s.group}>
            <legend>{l.thaiLegend}</legend>
            <button type="button" className={s.chip} aria-pressed={thaiOnly} onClick={() => go({ thai: !thaiOnly }, "push")}>
              {l.thaiOnly}
            </button>
          </fieldset>
          <fieldset className={s.group}>
            <legend>{l.sortBy}</legend>
            {SORTS.map(([v, label]) => (
              <button key={v} type="button" className={s.chip} aria-pressed={sort === v} onClick={() => go({ sort: v }, "push")}>
                {label}
              </button>
            ))}
          </fieldset>
        </div>
      </div>

      <p className={s.count} aria-live="polite" role="status">{fill(l.count, { n: results.length })}</p>

      {results.length ? (
        <ul className={s.grid}>
          {results.map((g, i) => <GameCard key={g.slug} game={g} index={i} lang={lang} l={l} cross={cross[g.slug]} thai={thai[g.slug]} />)}
        </ul>
      ) : (
        <div className={s.empty}>
          <h2>{l.emptyTitle}</h2>
          <p>{l.emptyDesc}</p>
          <button type="button" className="btn btn-primary" onClick={() => { setText(""); router.push(pathname, { scroll: false }); }}>
            {l.clear}
          </button>
        </div>
      )}
    </>
  );
}
