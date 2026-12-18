// Data-free half of the all-consoles search (safe for client components): slim item type, URL parsing, filtering.
import { normalize } from "./normalize";

export const ALL_PLATFORMS = ["switch2", "edition", "ps5", "pc", "xbox"] as const;
export type AllPlatform = (typeof ALL_PLATFORMS)[number];
export type AllSort = "latest" | "az" | "price";

/** Only what a card and the filters need. price: null = unconfirmed, 0 = free, else THB; o/x = original price / discount % when on sale. */
export type SlimGame = {
  s: string; // slug
  t: string; // title
  p: AllPlatform;
  d: string; // release date YYYY-MM-DD ("" = unknown)
  i?: string; // cover image URL (allowlisted store CDN; the source follows from the host) – omitted when none
  th: boolean; // Thai language confirmed in the platform's source (Switch 2 / Edition: Nintendo TH catalogue lists Thai, text/voice not split)
  pr: number | null;
  o?: number;
  x?: number;
};

export const PAGE_SIZE = 48;

export function parsePlatforms(values: string[]): AllPlatform[] {
  const out = new Set<AllPlatform>();
  for (const v of values.flatMap((x) => x.split(","))) if ((ALL_PLATFORMS as readonly string[]).includes(v)) out.add(v as AllPlatform);
  return ALL_PLATFORMS.filter((p) => out.has(p));
}
export function parseAllSort(v: string | null): AllSort {
  return v === "az" || v === "price" ? v : "latest";
}
export function parsePage(v: string | null): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 100 ? n : 1;
}

export function filterAll(list: SlimGame[], o: { q: string; platforms: AllPlatform[]; thai: boolean; sale: boolean; sort: AllSort }): SlimGame[] {
  const needle = normalize(o.q);
  const out = list.filter((g) => {
    if (o.platforms.length && !o.platforms.includes(g.p)) return false;
    if (o.thai && !g.th) return false;
    if (o.sale && g.x == null) return false;
    return !needle || normalize(g.t).includes(needle);
  });
  const byName = (a: SlimGame, b: SlimGame) => a.t.localeCompare(b.t, "th", { sensitivity: "base" });
  const key = (g: SlimGame) => (g.pr == null ? Number.POSITIVE_INFINITY : g.pr);
  return out.sort((a, b) =>
    o.sort === "az" ? byName(a, b) : o.sort === "price" ? key(a) - key(b) || byName(a, b) : b.d.localeCompare(a.d) || byName(a, b),
  );
}
