"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { PS5_GAMES, filterPs5, parsePs5Sort, parseThai, type Ps5Sort, type ThaiFilter } from "@/lib/ps5";
import { Ps5Card } from "./Ps5Card";
import s from "../games/games.module.css";

const THAI: [ThaiFilter, string][] = [
  ["all", "ทั้งหมด"],
  ["any", "มีภาษาไทย"],
  ["text", "ข้อความไทย"],
  ["voice", "เสียงไทย"],
];
const SORTS: [Ps5Sort, string][] = [
  ["latest", "วันวางจำหน่ายล่าสุด"],
  ["az", "ชื่อ A–Z"],
];

export function Ps5Browser() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const thai = parseThai(params.get("thai"));
  const sort = parsePs5Sort(params.get("sort"));

  const [text, setText] = useState(q);
  const [seenQ, setSeenQ] = useState(q);
  if (q !== seenQ) {
    setSeenQ(q);
    setText(q);
  }

  const results = useMemo(() => filterPs5(PS5_GAMES, q, thai, sort), [q, thai, sort]);

  function go(next: { q?: string; thai?: ThaiFilter; sort?: Ps5Sort }, mode: "push" | "replace") {
    const p = new URLSearchParams();
    const nq = (next.q ?? q).trim();
    const nt = next.thai ?? thai;
    const ns = next.sort ?? sort;
    if (nq) p.set("q", nq);
    if (nt !== "all") p.set("thai", nt);
    if (ns !== "latest") p.set("sort", ns);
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
          <label htmlFor="ps5-q" className="sr-only">ค้นหาเกม</label>
          <input
            id="ps5-q"
            type="search"
            value={text}
            placeholder="พิมพ์ชื่อเกม เช่น God of War"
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
          {results.map((g, i) => <Ps5Card key={g.slug} game={g} index={i} />)}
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
