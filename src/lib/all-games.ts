// Server-side builder of the slim cross-console index (see all-games-filter.ts for the shape).
import { GAMES, isOnSale as switchOnSale } from "@/lib/games";
import { EDITIONS, type ThPrice } from "@/lib/editions";
import { PS5_GAMES, isOnSale as ps5OnSale, psPrice } from "@/lib/ps5";
import { PC_GAMES, isOnSale as pcOnSale } from "@/lib/pc";
import type { SlimGame } from "./all-games-filter";

function thb(p: ThPrice | null | undefined, onSale: boolean): Pick<SlimGame, "pr" | "o" | "x"> {
  if (!p) return { pr: null };
  if (p.kind === "free") return { pr: 0 };
  return onSale && p.regular != null && p.discountPercent != null ? { pr: p.amount, o: p.regular, x: p.discountPercent } : { pr: p.amount };
}

export const ALL_GAMES: SlimGame[] = [
  ...GAMES.map((g): SlimGame => ({ s: g.slug, t: g.title, p: "switch2", d: g.releaseDateTh, th: false, ...thb(g.thPrice, switchOnSale(g)) })),
  ...EDITIONS.map((e): SlimGame => ({
    s: e.slug, t: e.fullTitle, p: "edition", d: e.releaseDateTh, th: false,
    ...thb(e.thPrice, e.thPrice?.kind === "paid" && (e.thPrice.discountPercent ?? 0) > 0),
  })),
  ...PS5_GAMES.map((g): SlimGame => ({
    s: g.slug, t: g.title, p: "ps5", d: g.releaseDate, th: g.thai.text === true || g.thai.voice === true || g.thaiVersion,
    ...thb(psPrice(g.slug)?.main?.price, ps5OnSale(g.slug)),
  })),
  ...PC_GAMES.map((g): SlimGame => ({
    s: g.slug, t: g.title, p: "pc", d: g.releaseDate ?? "", th: g.thai.interface === true || g.thai.audio === true,
    ...(g.price == null
      ? { pr: null }
      : g.price.free
        ? { pr: 0 }
        : pcOnSale(g)
          ? { pr: g.price.final, o: g.price.initial, x: g.price.discountPercent }
          : { pr: g.price.final }),
  })),
];
