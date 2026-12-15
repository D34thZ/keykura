import { GAMES, type Game, normalize } from "@/lib/games";
import { EDITIONS, type Edition } from "@/lib/editions";

export type CatalogEntry =
  | { kind: "game"; slug: string; title: string; publisher: string; game: Game }
  | { kind: "edition"; slug: string; title: string; publisher: string; edition: Edition };

export const CATALOG: CatalogEntry[] = [
  ...GAMES.map((game): CatalogEntry => ({ kind: "game", slug: game.slug, title: game.title, publisher: game.publisher, game })),
  ...EDITIONS.map((edition): CatalogEntry => ({ kind: "edition", slug: edition.slug, title: edition.fullTitle, publisher: edition.publisher, edition })),
];

const BY_SLUG = new Map(CATALOG.map((e) => [e.slug, e]));
const BY_TITLE = new Map<string, CatalogEntry>();
for (const e of CATALOG) if (!BY_TITLE.has(normalize(e.title))) BY_TITLE.set(normalize(e.title), e);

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
  return CATALOG.filter((e) => e.publisher === entry.publisher && e.slug !== entry.slug).slice(0, limit);
}
