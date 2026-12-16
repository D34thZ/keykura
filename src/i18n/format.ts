import { formatThaiDate } from "@/lib/games";
import type { Locale } from "./config";

const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-15" -> th: "15 ธ.ค. 2026" / en (en-GB style): "15 Dec 2026". No Date object, so no timezone surprises. */
export function formatDate(lang: Locale, iso: string): string {
  if (lang === "th") return formatThaiDate(iso);
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return "Not confirmed";
  return `${d} ${EN_MONTHS[m - 1]} ${y}`;
}

/** Fill "{n}"-style placeholders; used for strings that are passed to client components (functions can't cross that line). */
export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}

/** A UTC instant ("2027-01-05T16:59:59Z") -> its calendar date in Thailand (UTC+7): "2027-01-05". Thailand has no DST. */
export function thaiDateOf(iso: string): string {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? iso.slice(0, 10) : new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
}
