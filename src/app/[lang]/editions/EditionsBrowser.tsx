"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { EDITIONS, filterEditions, parsePrice, parseSort, type EditionSort, type PriceFilter } from "@/lib/editions";
import { EditionCard } from "./EditionCard";
import { fill } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { Dictionary, Plain } from "@/i18n";
import s from "../games/games.module.css";

type Props = { lang: Locale; l: Dictionary["list"]; t: Plain<Dictionary["editionsPage"]>; thai: Record<string, "y" | "n"> };

export function EditionsBrowser({ lang, l, t, thai }: Props) {
  const FILTERS: [PriceFilter, string][] = [
    ["all", t.filters.all],
    ["free", t.filters.free],
    ["paid", t.filters.paid],
  ];
  const SORTS: [EditionSort, string][] = [
    ["title", t.sorts.title],
    ["price", t.sorts.price],
  ];
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const rawPrice = parsePrice(params.get("price"));
  const box = params.get("box") === "1" || rawPrice === "box"; // legacy ?price=box
  const price: PriceFilter = rawPrice === "box" ? "all" : rawPrice;
  const sort = parseSort(params.get("sort"));
  const thaiOnly = params.get("thai") === "1";

  const [text, setText] = useState(q);
  const [seenQ, setSeenQ] = useState(q);
  if (q !== seenQ) {
    setSeenQ(q);
    setText(q);
  }

  const results = useMemo(
    () => filterEditions(EDITIONS, q, price, sort, box).filter((e) => !thaiOnly || thai[e.slug] === "y"),
    [q, price, sort, box, thaiOnly, thai],
  );

  function go(next: { q?: string; price?: PriceFilter; sort?: EditionSort; box?: boolean; thai?: boolean }, mode: "push" | "replace") {
    const p = new URLSearchParams();
    const nq = (next.q ?? q).trim();
    const np = next.price ?? price;
    if (nq) p.set("q", nq);
    if (np !== "all") p.set("price", np);
    if (next.box ?? box) p.set("box", "1");
    if (next.thai ?? thaiOnly) p.set("thai", "1");
    const ns = next.sort ?? sort;
    if (ns !== "title") p.set("sort", ns);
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
          <label htmlFor="editions-q" className="sr-only">{l.searchLabel}</label>
          <input
            id="editions-q"
            type="search"
            value={text}
            placeholder={t.placeholder}
            autoComplete="off"
            onChange={(e) => { setText(e.target.value); go({ q: e.target.value }, "replace"); }}
          />
        </form>
        <div className={s.groups}>
          <fieldset className={s.group}>
            <legend>{t.priceLegend}</legend>
            {FILTERS.map(([v, label]) => (
              <button key={v} type="button" className={s.chip} aria-pressed={price === v} onClick={() => go({ price: v }, "push")}>
                {label}
              </button>
            ))}
          </fieldset>
          <fieldset className={s.group}>
            <legend>{t.boxLegend}</legend>
            <button type="button" className={s.chip} aria-pressed={box} onClick={() => go({ box: !box }, "push")}>
              {t.filters.box}
            </button>
          </fieldset>
          <fieldset className={s.group}>
            <legend>{l.thaiLegend}</legend>
            <button type="button" className={s.chip} aria-pressed={thaiOnly} onClick={() => go({ thai: !thaiOnly }, "push")}>
              {l.thaiOnly}
            </button>
          </fieldset>
          <fieldset className={s.group}>
            <legend>{t.sortLegend}</legend>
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
          {results.map((e, i) => <EditionCard key={e.slug} edition={e} index={i} lang={lang} l={l} t={t} thai={thai[e.slug]} />)}
        </ul>
      ) : (
        <div className={s.empty}>
          <h3>{l.emptyTitle}</h3>
          <p>{l.emptyDesc}</p>
          <button type="button" className="btn btn-primary" onClick={() => { setText(""); router.push(pathname, { scroll: false }); }}>
            {l.clear}
          </button>
        </div>
      )}
    </>
  );
}
