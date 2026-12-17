import { CATALOG, type CatalogEntry } from "@/lib/catalog";
import { psPrice } from "@/lib/ps5";
import { priceDate } from "@/lib/pc";
import { priceDate as xboxPriceDate } from "@/lib/xbox";

/** Public (Thai-style) paths of the static pages; the sitemap emits each one in Thai and English. */
export const STATIC_PATHS = ["/", "/switch2", "/games", "/editions", "/playstation", "/pc", "/xbox", "/compare", "/guides/game-key-card", "/about"] as const;

const latest = (dates: (string | null | undefined)[]) => dates.filter((d): d is string => !!d).sort().at(-1);

/** Last time the data behind this game page was checked (YYYY-MM-DD) – never the build time. */
export function entryLastModified(e: CatalogEntry): string | undefined {
  switch (e.kind) {
    case "game": return latest([e.game.checkedAt, e.game.thPriceDate]);
    case "edition": return latest([e.edition.checkedAt, e.edition.thCheckedAt]);
    case "ps5": return latest([e.ps5.checkedAt, psPrice(e.slug)?.priceDate]);
    case "pc": return latest([e.pc.checkedAt, priceDate(e.pc)]);
    case "xbox": return latest([e.xbox.checkedAt, xboxPriceDate(e.xbox)]);
  }
}

const SECTION: Record<string, CatalogEntry["kind"][]> = {
  "/switch2": ["game"],
  "/editions": ["edition"],
  "/playstation": ["ps5"],
  "/pc": ["pc"],
  "/xbox": ["xbox"],
};

/** Static pages are as fresh as the newest data they list; the rest use the newest data overall. */
export function staticLastModified(path: string): string | undefined {
  const kinds = SECTION[path];
  if (path === "/about" || path === "/guides/game-key-card") return undefined; // no data behind them: omit rather than guess
  return latest(CATALOG.filter((e) => !kinds || kinds.includes(e.kind)).map(entryLastModified));
}

