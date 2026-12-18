// Supported languages of Switch 2 games / Editions from Nintendo Thailand's catalogue (src/data/nintendo-th/languages.json).
// The source gives ONE list of language codes with no text/voice split, so we only ever say "Thai is listed / not listed".
// SERVER-ONLY: the JSON is ~300 KB. Client components get a slim slug -> "y" | "n" map from their server page (see thaiMap).
import raw from "@/data/nintendo-th/languages.json";
import type { Locale } from "@/i18n/config";

export const NT_LANG_URL = "https://www.nintendo.com/th/";

type Rec = {
  slug: string;
  languages: string[] | null;
  thai: { any: boolean | null };
  languagesRaw: string | null;
  status: string;
  sourceUrl: string;
  checkedAt: string;
};

export type NtLang = {
  /** true = "th" is listed, false = a list exists without "th", null = no list / no record (= not confirmed). */
  any: boolean | null;
  /** Original codes from the catalogue (e.g. "zh_CN"); null when none. */
  codes: string[] | null;
  sourceUrl: string;
  checkedAt: string;
};

const RECS = new Map((raw as unknown as Rec[]).map((r) => [r.slug, r]));

export function ntLang(slug: string): NtLang | null {
  const r = RECS.get(slug);
  if (!r) return null;
  const hasList = r.status === "ok" && Array.isArray(r.languages) && r.languages.length > 0;
  return {
    any: hasList ? r.thai.any : null,
    codes: hasList ? r.languages : null,
    sourceUrl: r.sourceUrl,
    checkedAt: r.checkedAt.slice(0, 10),
  };
}

/** true / false / null (not confirmed) for a slug. */
export function ntThai(slug: string): boolean | null {
  return ntLang(slug)?.any ?? null;
}

/** Latest check date across the whole file (YYYY-MM-DD). */
export const NT_LANG_CHECKED_AT: string = [...RECS.values()].map((r) => r.checkedAt.slice(0, 10)).sort().at(-1)!;

/** slug -> "y" (Thai listed) | "n" (list without Thai); unconfirmed slugs are left out. Serializable for client lists. */
export function thaiMap(slugs: string[]): Record<string, "y" | "n"> {
  const out: Record<string, "y" | "n"> = {};
  for (const s of slugs) {
    const v = ntThai(s);
    if (v !== null) out[s] = v ? "y" : "n";
  }
  return out;
}

/** "zh_CN" -> "Chinese (China)" / "จีน (จีน)". Falls back to the raw code when Intl cannot name it. */
export function languageName(code: string, lang: Locale): string {
  try {
    return new Intl.DisplayNames([lang], { type: "language" }).of(code.replace(/_/g, "-")) ?? code;
  } catch {
    return code;
  }
}
