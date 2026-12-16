"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { PC_GAMES, filterPc, parsePcSort, parsePcThai, type PcSort, type PcThai } from "@/lib/pc";
import { PcCard } from "./PcCard";
import s from "../games/games.module.css";

const THAI: [PcThai, string][] = [
  ["all", "ทั้งหมด"],
  ["interface", "ภาษาไทย"],
  ["audio", "เสียงไทย"],
];
const SORTS: [PcSort, string][] = [
  ["popular", "ขายดี"],
  ["az", "ชื่อ A–Z"],
  ["price", "ราคาต่ำสุด"],
];

export function PcBrowser() {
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
          <label htmlFor="pc-q" className="sr-only">ค้นหาเกม</label>
          <input
            id="pc-q"
            type="search"
            value={text}
            placeholder="พิมพ์ชื่อเกม เช่น Cyberpunk"
            autoComplete="off"
            onChange={(e) => { setText(e.target.value); go({ q: e.target.value }, "replace"); }}
          />
        </form>
        <div className={s.groups}>
          <fieldset className={s.group}>
            <legend>ภาษาไทย</legend>
            {THAI.map(([v, label]) => (
              <button key={v} type="button" className={s.chip} aria-pressed={thai === v} onClick={() => go({ thai: v }, "push")}>
                {label}
              </button>
            ))}
          </fieldset>
          <fieldset className={s.group}>
            <legend>ราคา</legend>
            <button type="button" className={s.chip} aria-pressed={sale} onClick={() => go({ sale: !sale }, "push")}>
              ลดราคาอยู่
            </button>
          </fieldset>
          <fieldset className={s.group}>
            <legend>เรียงตาม</legend>
            {SORTS.map(([v, label]) => (
              <button key={v} type="button" className={s.chip} aria-pressed={sort === v} onClick={() => go({ sort: v }, "push")}>
                {label}
              </button>
            ))}
          </fieldset>
        </div>
      </div>

      <p className={s.count} aria-live="polite" role="status">พบ {results.length} เกม</p>

      {results.length ? (
        <ul className={s.grid}>
          {results.map((g, i) => <PcCard key={g.slug} game={g} index={i} />)}
        </ul>
      ) : (
        <div className={s.empty}>
          <h3>ไม่เจอเกมที่ตรงกับที่ค้นหา</h3>
          <p>ลองสะกดให้สั้นลง หรือล้างตัวกรองเพื่อดูเกมทั้งหมดอีกครั้ง</p>
          <button type="button" className="btn btn-primary" onClick={() => { setText(""); router.push(pathname, { scroll: false }); }}>
            ล้างตัวกรอง
          </button>
        </div>
      )}
    </>
  );
}
