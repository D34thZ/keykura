"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { PS5_GAMES, filterPs5, parsePs5Sort, parseThai, type Ps5Sort, type ThaiFilter } from "@/lib/ps5";
import { Ps5Card } from "./Ps5Card";
import { fill } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { Dictionary, Plain } from "@/i18n";
import s from "../games/games.module.css";

type Props = { lang: Locale; l: Dictionary["list"]; t: Plain<Dictionary["ps5"]>; cross: Record<string, string> };

export function Ps5Browser({ lang, l, t, cross }: Props) {
  const THAI: [ThaiFilter, string][] = [
    ["all", t.thai.all],
    ["any", t.thai.any],
    ["text", t.thai.text],
    ["voice", t.thai.voice],
  ];
  const SORTS: [Ps5Sort, string][] = [
    ["latest", t.sorts.latest],
    ["az", t.sorts.az],
    ["price", t.sorts.price],
  ];
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const thai = parseThai(params.get("thai"));
  const sort = parsePs5Sort(params.get("sort"));
  const sale = params.get("sale") === "1";
  const psplus = params.get("psplus") === "1";

  const [text, setText] = useState(q);
  const [seenQ, setSeenQ] = useState(q);
  if (q !== seenQ) {
    setSeenQ(q);
    setText(q);
  }

  const results = useMemo(() => filterPs5(PS5_GAMES, q, thai, sort, { sale, psplus }), [q, thai, sort, sale, psplus]);

  function go(next: { q?: string; thai?: ThaiFilter; sort?: Ps5Sort; sale?: boolean; psplus?: boolean }, mode: "push" | "replace") {
    const p = new URLSearchParams();
    const nq = (next.q ?? q).trim();
    const nt = next.thai ?? thai;
    const ns = next.sort ?? sort;
    if (nq) p.set("q", nq);
    if (nt !== "all") p.set("thai", nt);
    if (ns !== "latest") p.set("sort", ns);
    if (next.sale ?? sale) p.set("sale", "1");
    if (next.psplus ?? psplus) p.set("psplus", "1");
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
          <label htmlFor="ps5-q" className="sr-only">{l.searchLabel}</label>
          <input
            id="ps5-q"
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
            <button type="button" className={s.chip} aria-pressed={sale} onClick={() => go({ sale: !sale }, "push")}>{t.onSale}</button>
            <button type="button" className={s.chip} aria-pressed={psplus} onClick={() => go({ psplus: !psplus }, "push")}>{t.plusOnly}</button>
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
          {results.map((g, i) => <Ps5Card key={g.slug} game={g} index={i} lang={lang} l={l} t={t} cross={cross[g.slug]} />)}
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
