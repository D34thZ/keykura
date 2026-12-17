"use client";

import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ALL_PLATFORMS, PAGE_SIZE, filterAll, parseAllSort, parsePage, parsePlatforms, type AllPlatform, type AllSort, type SlimGame } from "@/lib/all-games-filter";
import { AllGameCard } from "./AllGameCard";
import { fill } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { Dictionary, Plain } from "@/i18n";
import s from "./games.module.css";

type Props = { lang: Locale; l: Dictionary["list"]; t: Plain<Dictionary["allGames"]>; games: SlimGame[] };
type Next = { q?: string; platforms?: AllPlatform[]; thai?: boolean; sale?: boolean; sort?: AllSort; page?: number };

export function AllGamesBrowser({ lang, l, t, games }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const platforms = parsePlatforms(params.getAll("platform"));
  const thai = params.get("thai") === "1";
  const sale = params.get("sale") === "1";
  const sort = parseAllSort(params.get("sort"));
  const page = parsePage(params.get("page"));

  const [text, setText] = useState(q);
  const [seenQ, setSeenQ] = useState(q);
  if (q !== seenQ) {
    setSeenQ(q);
    setText(q);
  }

  const results = filterAll(games, { q, platforms, thai, sale, sort });

  function urlFor(next: Next): string {
    const p = new URLSearchParams();
    const nq = (next.q ?? q).trim();
    if (nq) p.set("q", nq);
    for (const pl of next.platforms ?? platforms) p.append("platform", pl);
    if (next.thai ?? thai) p.set("thai", "1");
    if (next.sale ?? sale) p.set("sale", "1");
    const ns = next.sort ?? sort;
    if (ns !== "latest") p.set("sort", ns);
    const np = next.page ?? 1; // any filter change goes back to the first page
    if (np > 1) p.set("page", String(np));
    const qs = p.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }
  function go(next: Next, mode: "push" | "replace") {
    const url = urlFor(next);
    if (mode === "push") router.push(url, { scroll: false });
    else router.replace(url, { scroll: false });
  }
  const togglePlatform = (p: AllPlatform) => go({ platforms: platforms.includes(p) ? platforms.filter((x) => x !== p) : [...platforms, p] }, "push");

  const shown = results.slice(0, PAGE_SIZE * page);
  const SORTS: [AllSort, string][] = [["latest", t.sorts.latest], ["az", t.sorts.az], ["price", t.sorts.price]];

  return (
    <>
      <div className={s.tools} id="search">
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
            <legend>{t.platformLegend}</legend>
            {ALL_PLATFORMS.map((p) => (
              <button key={p} type="button" className={s.chip} aria-pressed={platforms.includes(p)} onClick={() => togglePlatform(p)}>
                {t.platforms[p]}
              </button>
            ))}
          </fieldset>
          <fieldset className={s.group}>
            <legend>{t.thaiLegend}</legend>
            <button type="button" className={s.chip} aria-pressed={thai} onClick={() => go({ thai: !thai }, "push")}>{t.thaiOnly}</button>
          </fieldset>
          <fieldset className={s.group}>
            <legend>{t.saleLegend}</legend>
            <button type="button" className={s.chip} aria-pressed={sale} onClick={() => go({ sale: !sale }, "push")}>{t.saleOnly}</button>
          </fieldset>
          <fieldset className={s.group}>
            <legend>{l.sortBy}</legend>
            {SORTS.map(([v, label]) => (
              <button key={v} type="button" className={s.chip} aria-pressed={sort === v} onClick={() => go({ sort: v }, "push")}>{label}</button>
            ))}
          </fieldset>
        </div>
      </div>

      <p className={s.count} aria-live="polite" role="status">
        {results.length > shown.length ? fill(t.shown, { shown: shown.length, n: results.length }) : fill(l.count, { n: results.length })}
      </p>

      {results.length ? (
        <>
          <ul className={s.grid}>
            {shown.map((g, i) => <AllGameCard key={g.s} game={g} index={i} lang={lang} l={l} t={t} />)}
          </ul>
          {results.length > shown.length && (
            <p style={{ marginTop: "1.5rem", textAlign: "center" }}>
              <Link className="btn btn-ghost" href={urlFor({ page: page + 1 })} scroll={false}>{t.more}</Link>
            </p>
          )}
        </>
      ) : (
        <div className={s.empty}>
          <h2>{l.emptyTitle}</h2>
          <p>{l.emptyDesc}</p>
          <button type="button" className="btn btn-primary" onClick={() => { setText(""); router.push(pathname, { scroll: false }); }}>{l.clear}</button>
        </div>
      )}
    </>
  );
}
