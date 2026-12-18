"use client";

import { useEffect, useRef, useState } from "react";
import type { GameImage } from "@/lib/cover";
import s from "./GameCover.module.css";

/**
 * The real <img> + its credit. Client-side only for one reason: if the store's CDN fails (blocked, 404, offline) the
 * whole thing disappears and the card's own fallback (the tinted tile with initials, rendered behind) shows instead –
 * never a broken-image icon. Server-rendered images that fail before hydration are caught by the `complete` check.
 */
export function CoverImg({ image, alt, credit, priority }: { image: GameImage; alt: string; credit: string; priority: boolean }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, []);
  if (failed) return null;
  return (
    <>
      {/* plain <img>: the site runs on Cloudflare without the Next image optimizer; hotlinked on purpose (AGENTS.md #6) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={ref}
        className={s.img}
        src={image.url}
        alt={alt}
        width={image.width ?? undefined}
        height={image.height ?? undefined}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={priority ? "high" : undefined}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
      <small className={s.credit}>{credit}</small>
    </>
  );
}
