// Server-side builder of the slim cross-console index (see all-games-filter.ts for the shape).
import { GAMES, isOnSale as switchOnSale } from "@/lib/games";
import { EDITIONS, type ThPrice } from "@/lib/editions";
import { PS5_GAMES, isOnSale as ps5OnSale, psPrice } from "@/lib/ps5";
import { PC_GAMES, isOnSale as pcOnSale } from "@/lib/pc";
import { XBOX_GROUPS, hasThai, isOnSale as xboxOnSale } from "@/lib/xbox";
import { ntThai } from "@/lib/nintendo-lang";
import type { SlimGame } from "./all-games-filter";
import type { GameImage } from "./cover";

/** `{ i: url }` only when there is an image, so the slim JSON does not grow for games without one. */
const img = (x: GameImage | null): { i?: string } => (x ? { i: x.url } : {});

function thb(p: ThPrice | null | undefined, onSale: boolean): Pick<SlimGame, "pr" | "o" | "x"> {
  if (!p) return { pr: null };
  if (p.kind === "free") return { pr: 0 };
  return onSale && p.regular != null && p.discountPercent != null ? { pr: p.amount, o: p.regular, x: p.discountPercent } : { pr: p.amount };
}

export const ALL_GAMES: SlimGame[] = [
  ...GAMES.map((g): SlimGame => ({ s: g.slug, t: g.title, p: "switch2", d: g.releaseDateTh, th: ntThai(g.slug) === true, ...img(g.image), ...thb(g.thPrice, switchOnSale(g)) })),
  ...EDITIONS.map((e): SlimGame => ({
    s: e.slug, t: e.fullTitle, p: "edition", d: e.releaseDateTh, th: ntThai(e.slug) === true, ...img(e.image),
    ...thb(e.thPrice, e.thPrice?.kind === "paid" && (e.thPrice.discountPercent ?? 0) > 0),
  })),
  ...PS5_GAMES.map((g): SlimGame => ({
    s: g.slug, t: g.title, p: "ps5", d: g.releaseDate, th: g.thai.text === true || g.thai.voice === true || g.thaiVersion, ...img(g.image),
    ...thb(psPrice(g.slug)?.main?.price, ps5OnSale(g.slug)),
  })),
  ...PC_GAMES.map((g): SlimGame => ({
    s: g.slug, t: g.title, p: "pc", d: g.releaseDate ?? "", th: g.thai.interface === true || g.thai.audio === true, ...img(g.image),
    ...(g.price == null
      ? { pr: null }
      : g.price.free
        ? { pr: 0 }
        : pcOnSale(g)
          ? { pr: g.price.final, o: g.price.initial, x: g.price.discountPercent }
          : { pr: g.price.final }),
  })),
  // one entry per game (its cheapest edition), like the Xbox list page; other editions stay reachable from that page
  ...XBOX_GROUPS.map((x): SlimGame => {
    const g = x.main;
    const p = g.price;
    return {
      s: g.slug, t: x.title, p: "xbox", d: g.releaseDate ?? "", th: hasThai(g), ...img(g.image),
      ...(p == null ? { pr: null } : p.kind === "free" ? { pr: 0 } : xboxOnSale(g) ? { pr: p.amount, o: p.regular!, x: p.discountPercent ?? 0 } : { pr: p.amount }),
    };
  }),
];
