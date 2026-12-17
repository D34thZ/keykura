"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { XBOX_GROUPS, filterXbox, parseXboxSort, type XboxSort } from "@/lib/xbox";
import { XboxCard } from "./XboxCard";
import { fill } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { Dictionary, Plain } from "@/i18n";
import s from "../games/games.module.css";

type Props = { lang: Locale; l: Dictionary["list"]; t: Plain<Dictionary["xbox"]>; cross: Record<string, string> };

type Next = { q?: string; gamepass?: boolean; sale?: boolean; first?: boolean; thai?: boolean; sort?: XboxSort };

export function XboxBrowser({ lang, l, t, cross }: Props) {
  const SORTS: [XboxSort, string][] = [
    ["popular", t.sorts.popular],
    ["price", t.sorts.price],
    ["az", t.sorts.az],
  ];
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const gamepass = params.get("gamepass") === "1";
  const sale = params.get("sale") === "1";
  const first = params.get("first") === "1";
  const thai = params.get("thai") === "1";
  const sort = parseXboxSort(params.get("sort"));

  const [text, setText] = useState(q);
  const [seenQ, setSeenQ] = useState(q);
  if (q !== seenQ) {
    setSeenQ(q);
    setText(q);
  }

  const results = useMemo(() => filterXbox(XBOX_GROUPS, { q, gamepass, sale, first, thai, sort }), [q, gamepass, sale, first, thai, sort]);

  function go(next: Next, mode: "push" | "replace") {
    const p = new URLSearchParams();
    const nq = (next.q ?? q).trim();
    if (nq) p.set("q", nq);
    if (next.gamepass ?? gamepass) p.set("gamepass", "1");
    if (next.sale ?? sale) p.set("sale", "1");
    if (next.first ?? first) p.set("first", "1");
    if (next.thai ?? thai) p.set("thai", "1");
    const ns = next.sort ?? sort;
    if (ns !== "popular") p.set("sort", ns);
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
          <label htmlFor="xbox-q" className="sr-only">{l.searchLabel}</label>
          <input
            id="xbox-q"
            type="search"
            value={text}
            placeholder={t.placeholder}
            autoComplete="off"
            onChange={(e) => { setText(e.target.value); go({ q: e.target.value }, "replace"); }}
          />
        </form>
        <div className={s.groups}>
          <fieldset className={s.group}>
            <legend>{t.passLegend}</legend>
            <button type="button" className={s.chip} aria-pressed={gamepass} onClick={() => go({ gamepass: !gamepass }, "push")}>{t.passOnly}</button>
          </fieldset>
          <fieldset className={s.group}>
            <legend>{t.priceLegend}</legend>
            <button type="button" className={s.chip} aria-pressed={sale} onClick={() => go({ sale: !sale }, "push")}>{t.onSale}</button>
          </fieldset>
          <fieldset className={s.group}>
            <legend>{t.firstLegend}</legend>
            <button type="button" className={s.chip} aria-pressed={first} onClick={() => go({ first: !first }, "push")}>{t.firstOnly}</button>
          </fieldset>
          <fieldset className={s.group}>
            <legend>{t.thaiLegend}</legend>
            <button type="button" className={s.chip} aria-pressed={thai} onClick={() => go({ thai: !thai }, "push")}>{t.thaiOnly}</button>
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
          {results.map((g, i) => <XboxCard key={g.key} group={g} index={i} lang={lang} t={t} cross={cross} />)}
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
