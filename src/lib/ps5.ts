import raw from "@/data/playstation-th/ps5-games.json";
import { normalize } from "@/lib/games";

export type Ps5Game = {
  slug: string;
  title: string;
  productName: string;
  thaiVersion: boolean;
  platforms: string[];
  publisher: string;
  releaseDate: string; // YYYY-MM-DD
  thai: { text: boolean | null; voice: boolean | null };
  languagesRaw: string | null;
  sourceUrl: string;
  checkedAt: string;
};

export const PS5_GAMES = raw as Ps5Game[];
export const PS5_LIST_URL = "https://www.playstation.com/th-th/ps5/games/";

export type ThaiFilter = "all" | "any" | "text" | "voice";
export type Ps5Sort = "latest" | "az";

export function parseThai(v: string | null): ThaiFilter {
  return v === "any" || v === "text" || v === "voice" ? v : "all";
}
export function parsePs5Sort(v: string | null): Ps5Sort {
  return v === "az" ? "az" : "latest";
}

export type ThaiBadgeKey = "text" | "voice" | "version" | "none" | "unknown";
export type ThaiBadge = { key: ThaiBadgeKey; tone: "ok" | "none" | "unknown" };

/** Thai-language badges for a card, following the rules in the PS5 spec (issue #20). The label comes from the dictionary (ps5.badges[key]). */
export function thaiBadges(g: Ps5Game): ThaiBadge[] {
  const out: ThaiBadge[] = [];
  if (g.thai.text === true) out.push({ key: "text", tone: "ok" });
  if (g.thai.voice === true) out.push({ key: "voice", tone: "ok" });
  if (out.length) return out;
  if (g.thaiVersion) return [{ key: "version", tone: "ok" }];
  if (g.thai.text === false) return [{ key: "none", tone: "none" }];
  return [{ key: "unknown", tone: "unknown" }];
}

export function platformLabel(g: Ps5Game): string {
  return g.platforms.includes("PS4") ? "PS4 + PS5" : "PS5";
}

export function filterPs5(games: Ps5Game[], q: string, thai: ThaiFilter, sort: Ps5Sort): Ps5Game[] {
  const needle = normalize(q);
  const out = games.filter((g) => {
    if (thai === "any" && !(g.thai.text === true || g.thaiVersion)) return false;
    if (thai === "text" && g.thai.text !== true) return false;
    if (thai === "voice" && g.thai.voice !== true) return false;
    return !needle || normalize(g.title).includes(needle) || normalize(g.productName).includes(needle);
  });
  return out.sort((a, b) =>
    sort === "az"
      ? a.title.localeCompare(b.title, "th", { sensitivity: "base" })
      : b.releaseDate.localeCompare(a.releaseDate) || a.title.localeCompare(b.title, "th"),
  );
}
