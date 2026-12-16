import raw from "@/data/nintendo-th/switch2-games.json";

export type Game = {
  slug: string;
  title: string;
  publisher: string;
  releaseDateTh: string; // YYYY-MM-DD
  bundle?: boolean;
  formats: string[];
  sourceUrl: string;
  checkedAt: string;
};

export type FormatFilter = "all" | "cartridge" | "digital";
export type SortKey = "latest" | "title";

export const GAMES = raw as Game[];

const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** "2025-06-26" -> "26 มิ.ย. 2025" (no Date object, so no timezone surprises) */
export function formatThaiDate(iso: string): string {
  // Steam data stores full timestamps ("2026-12-15T13:48:54.039Z"); only the date part is shown
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return "ยังไม่ยืนยัน";
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Lowercase, drop ™ ® ©, strip Latin accents (Thai marks are left alone). */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[™®©]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function parseFormat(v: string | null): FormatFilter {
  return v === "cartridge" || v === "digital" ? v : "all";
}
export function parseSort(v: string | null): SortKey {
  return v === "title" ? "title" : "latest";
}

export function hasCartridge(g: Game) {
  return g.formats.includes("cartridge");
}

export function filterGames(games: Game[], q: string, format: FormatFilter, sort: SortKey): Game[] {
  const needle = normalize(q);
  const out = games.filter((g) => {
    if (format === "cartridge" && !hasCartridge(g)) return false;
    if (format === "digital" && hasCartridge(g)) return false;
    return !needle || normalize(g.title).includes(needle);
  });
  return out.sort((a, b) =>
    sort === "title"
      ? a.title.localeCompare(b.title, "en", { sensitivity: "base" })
      : b.releaseDateTh.localeCompare(a.releaseDateTh) || a.title.localeCompare(b.title, "en"),
  );
}
