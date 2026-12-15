"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { GAMES, filterGames, parseFormat, parseSort, type FormatFilter, type SortKey } from "@/lib/games";
import { GameCard } from "./GameCard";
import s from "./games.module.css";

const FORMATS: [FormatFilter, string][] = [
  ["all", "ทั้งหมด"],
  ["cartridge", "มีแบบตลับ"],
  ["digital", "ดาวน์โหลดอย่างเดียว"],
];
const SORTS: [SortKey, string][] = [
  ["latest", "วันวางจำหน่ายล่าสุด"],
  ["title", "ชื่อ A–Z"],
];

export function GamesBrowser() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const format = parseFormat(params.get("format"));
  const sort = parseSort(params.get("sort"));

  // keep the typed text locally so the caret never jumps; re-sync when the URL changes (back button, clear)
  const [text, setText] = useState(q);
  const [seenQ, setSeenQ] = useState(q);
  if (q !== seenQ) {
    setSeenQ(q);
    setText(q);
  }

  const results = useMemo(() => filterGames(GAMES, q, format, sort), [q, format, sort]);

  function go(next: { q?: string; format?: FormatFilter; sort?: SortKey }, mode: "push" | "replace") {
    const p = new URLSearchParams();
    const nq = (next.q ?? q).trim();
    const nf = next.format ?? format;
    const ns = next.sort ?? sort;
    if (nq) p.set("q", nq);
    if (nf !== "all") p.set("format", nf);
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
          <label htmlFor="games-q" className="sr-only">ค้นหาเกม</label>
          <input
            id="games-q"
            type="search"
            value={text}
            placeholder="พิมพ์ชื่อเกม เช่น Mario Kart World"
            autoComplete="off"
            onChange={(e) => { setText(e.target.value); go({ q: e.target.value }, "replace"); }}
          />
        </form>
        <div className={s.groups}>
          <fieldset className={s.group}>
            <legend>รูปแบบ</legend>
            {FORMATS.map(([v, label]) => (
              <button key={v} type="button" className={s.chip} aria-pressed={format === v} onClick={() => go({ format: v }, "push")}>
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
          {results.map((g, i) => <GameCard key={g.slug} game={g} index={i} />)}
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
