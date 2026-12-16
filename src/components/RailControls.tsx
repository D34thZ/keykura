"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import s from "./RailControls.module.css";

/** Buttons use aria-disabled (not `disabled`) so a focused button keeps focus when the rail reaches an end (keyboard / TV remote).
 * Horizontal rail with prev/next buttons and Left/Right arrow-key support. Cards are passed in as children. */
export function RailControls({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  const rail = useRef<HTMLDivElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const update = useCallback(() => {
    const el = rail.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 1);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  }, []);

  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [update]);

  const scrollByCard = useCallback((dir: 1 | -1) => {
    const el = rail.current;
    if (!el) return;
    const card = el.firstElementChild as HTMLElement | null;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const step = (card ? card.getBoundingClientRect().width : el.clientWidth * 0.8) + gap;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * step, behavior: reduce ? "instant" : "smooth" });
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    scrollByCard(e.key === "ArrowRight" ? 1 : -1);
  };

  return (
    <>
      <div className={`container ${s.controls}`}>
        <button type="button" className={s.btn} onClick={() => { if (!atStart) scrollByCard(-1); }} aria-disabled={atStart} aria-label="ก่อนหน้า" data-rail="prev">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <button type="button" className={s.btn} onClick={() => { if (!atEnd) scrollByCard(1); }} aria-disabled={atEnd} aria-label="ถัดไป" data-rail="next">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      <div ref={rail} className={className} tabIndex={0} aria-label={label} onKeyDown={onKeyDown}>
        {children}
      </div>
    </>
  );
}
