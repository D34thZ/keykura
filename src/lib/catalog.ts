import { GAMES, type Game, normalize } from "@/lib/games";
import { PS5_GAMES, type Ps5Game } from "@/lib/ps5";
import { PC_GAMES, type PcGame, pcPublisher } from "@/lib/pc";
import { XBOX_GAMES, type XboxGame, xboxPublisher } from "@/lib/xbox";
import { EDITIONS, type Edition } from "@/lib/editions";
import type { GameImage } from "@/lib/cover";

export type CatalogEntry =
  | { kind: "game"; slug: string; title: string; publisher: string; game: Game }
  | { kind: "edition"; slug: string; title: string; publisher: string; edition: Edition }
  | { kind: "ps5"; slug: string; title: string; publisher: string; ps5: Ps5Game }
  | { kind: "pc"; slug: string; title: string; publisher: string; pc: PcGame }
  | { kind: "xbox"; slug: string; title: string; publisher: string; xbox: XboxGame };

export const CATALOG: CatalogEntry[] = [
  ...GAMES.map((game): CatalogEntry => ({ kind: "game", slug: game.slug, title: game.title, publisher: game.publisher, game })),
  ...EDITIONS.map((edition): CatalogEntry => ({ kind: "edition", slug: edition.slug, title: edition.fullTitle, publisher: edition.publisher, edition })),
  ...PS5_GAMES.map((ps5): CatalogEntry => ({ kind: "ps5", slug: ps5.slug, title: ps5.title, publisher: ps5.publisher, ps5 })),
  ...PC_GAMES.map((pc): CatalogEntry => ({ kind: "pc", slug: pc.slug, title: pc.title, publisher: pcPublisher(pc), pc })),
  ...XBOX_GAMES.map((xbox): CatalogEntry => ({ kind: "xbox", slug: xbox.slug, title: xbox.title, publisher: xboxPublisher(xbox), xbox })),
];

const BY_SLUG = new Map(CATALOG.map((e) => [e.slug, e]));
const BY_TITLE = new Map<string, CatalogEntry>();
for (const e of CATALOG) if (e.kind !== "ps5" && e.kind !== "pc" && e.kind !== "xbox" && !BY_TITLE.has(normalize(e.title))) BY_TITLE.set(normalize(e.title), e);

export function getEntry(slug: string): CatalogEntry | undefined {
  return BY_SLUG.get(slug);
}

/** Link target for a title (matched by normalized title), or null when we have no page for it. */
export function slugForTitle(title: string): string | null {
  return BY_TITLE.get(normalize(title))?.slug ?? null;
}

export function gameHref(slug: string): string {
  return `/games/${slug}`;
}

/** Up to `limit` other entries from the same publisher (games first, stable order). */
export function samePublisher(entry: CatalogEntry, limit = 4): CatalogEntry[] {
  // PS5, PC and Xbox pages only suggest games of their own platform; Nintendo pages never suggest them
  const group = (k: CatalogEntry["kind"]) => (k === "ps5" || k === "pc" || k === "xbox" ? k : "nintendo");
  return CATALOG.filter((e) => e.publisher === entry.publisher && e.slug !== entry.slug && group(e.kind) === group(entry.kind)).slice(0, limit);
}

/** The store cover of any catalog entry (null = none known). */
export function imageOf(e: CatalogEntry): GameImage | null {
  switch (e.kind) {
    case "game": return e.game.image;
    case "edition": return e.edition.image;
    case "ps5": return e.ps5.image;
    case "pc": return e.pc.image;
    case "xbox": return e.xbox.image;
  }
}
