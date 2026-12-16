"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { EDITIONS, filterEditions, parsePrice, type PriceFilter } from "@/lib/editions";
import { EditionCard } from "./EditionCard";
import s from "../games/games.module.css";

const FILTERS: [PriceFilter, string][] = [
  ["all", "ทั้งหมด"],
  ["free", "อัปเกรดฟรี"],
  ["paid", "เสียเงิน"],
  ["box", "มีกล่องในไทย"],
];

export function EditionsBrowser() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const price = parsePrice(params.get("price"));

  const [text, setText] = useState(q);
  const [seenQ, setSeenQ] = useState(q);
  if (q !== seenQ) {
    setSeenQ(q);
    setText(q);
  }

  const results = useMemo(() => filterEditions(EDITIONS, q, price), [q, price]);

  function go(next: { q?: string; price?: PriceFilter }, mode: "push" | "replace") {
    const p = new URLSearchParams();
    const nq = (next.q ?? q).trim();
    const np = next.price ?? price;
    if (nq) p.set("q", nq);
    if (np !== "all") p.set("price", np);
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
          <label htmlFor="editions-q" className="sr-only">ค้นหาเกม</label>
          <input
            id="editions-q"
            type="search"
            value={text}
            placeholder="พิมพ์ชื่อเกม เช่น Super Mario Bros. Wonder"
            autoComplete="off"
            onChange={(e) => { setText(e.target.value); go({ q: e.target.value }, "replace"); }}
          />
        </form>
        <div className={s.groups}>
          <fieldset className={s.group}>
            <legend>ราคาอัปเกรด</legend>
            {FILTERS.map(([v, label]) => (
              <button key={v} type="button" className={s.chip} aria-pressed={price === v} onClick={() => go({ price: v }, "push")}>
                {label}
              </button>
            ))}
          </fieldset>
        </div>
      </div>

      <p className={s.count} aria-live="polite" role="status">พบ {results.length} เกม</p>

      {results.length ? (
        <ul className={s.grid}>
          {results.map((e, i) => <EditionCard key={e.slug} edition={e} index={i} />)}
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
