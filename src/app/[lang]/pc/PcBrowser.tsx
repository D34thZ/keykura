"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { PC_GAMES, filterPc, parsePcSort, parsePcThai, type PcSort, type PcThai } from "@/lib/pc";
import { PcCard } from "./PcCard";
import { fill } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { Dictionary, Plain } from "@/i18n";
import s from "../games/games.module.css";

type Props = { lang: Locale; l: Dictionary["list"]; t: Plain<Dictionary["pc"]>; cross: Record<string, string> };

export function PcBrowser({ lang, l, t, cross }: Props) {
  const THAI: [PcThai, string][] = [
    ["all", t.thai.all],
    ["interface", t.thai.interface],
    ["audio", t.thai.audio],
  ];
  const SORTS: [PcSort, string][] = [
    ["popular", t.sorts.popular],
    ["az", t.sorts.az],
    ["price", t.sorts.price],
  ];
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const thai = parsePcThai(params.get("thai"));
  const sale = params.get("sale") === "1";
  const sort = parsePcSort(params.get("sort"));

  const [text, setText] = useState(q);
  const [seenQ, setSeenQ] = useState(q);
  if (q !== seenQ) {
    setSeenQ(q);
    setText(q);
  }

  const results = useMemo(() => filterPc(PC_GAMES, q, thai, sale, sort), [q, thai, sale, sort]);

  function go(next: { q?: string; thai?: PcThai; sale?: boolean; sort?: PcSort }, mode: "push" | "replace") {
    const p = new URLSearchParams();
    const nq = (next.q ?? q).trim();
    const nt = next.thai ?? thai;
    const nsale = next.sale ?? sale;
    const ns = next.sort ?? sort;
    if (nq) p.set("q", nq);
    if (nt !== "all") p.set("thai", nt);
    if (nsale) p.set("sale", "1");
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
          <label htmlFor="pc-q" className="sr-only">{l.searchLabel}</label>
          <input
            id="pc-q"
            type="search"
            value={text}
            placeholder={t.placeholder}
            autoComplete="off"
            onChange={(e) => { setText(e.target.value); go({ q: e.target.value }, "replace"); }}
          />
        </form>
        <div className={s.groups}>
          <fieldset className={s.group}>
            <legend>{t.thaiLegend}</legend>
            {THAI.map(([v, label]) => (
              <button key={v} type="button" className={s.chip} aria-pressed={thai === v} onClick={() => go({ thai: v }, "push")}>
                {label}
              </button>
            ))}
          </fieldset>
          <fieldset className={s.group}>
            <legend>{t.priceLegend}</legend>
            <button type="button" className={s.chip} aria-pressed={sale} onClick={() => go({ sale: !sale }, "push")}>
              {t.onSale}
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
          {results.map((g, i) => <PcCard key={g.slug} game={g} index={i} lang={lang} t={t} cross={cross[g.slug]} />)}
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
