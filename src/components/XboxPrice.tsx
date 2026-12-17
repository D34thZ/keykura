import { type XboxGame, formatBaht, saleEndDay } from "@/lib/xbox";
import { fill } from "@/i18n/format";
import { formatDate } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { Dictionary, Plain } from "@/i18n";
import s from "@/app/[lang]/games/games.module.css";

export type XboxText = Plain<Dictionary["xbox"]>;

/** Price block shared by the Xbox card and detail page. Baht only, never converted; no price = "ยังไม่ยืนยัน". */
export function XboxPrice({ game, t, lang, showUntil = false }: { game: XboxGame; t: XboxText; lang?: Locale; showUntil?: boolean }) {
  const p = game.price;
  if (!p) return <p className={s.price}>{t.priceUnconfirmed}</p>;
  if (p.kind === "free") return <p className={s.price}><strong>{t.free}</strong></p>;
  const until = showUntil && lang ? saleEndDay(game) : null;
  return (
    <p className={s.price}>
      <strong>{formatBaht(p.amount)}</strong>
      {p.regular !== null && p.regular > p.amount && (
        <>
          {" "}
          <s aria-label={fill(t.originalPrice, { price: formatBaht(p.regular) })}>{formatBaht(p.regular)}</s>
          {p.discountPercent !== null && <> <span className="badge badge-red">-{p.discountPercent}%</span></>}
        </>
      )}
      {until && lang && <small> · {fill(t.saleUntil, { date: formatDate(lang, until) })}</small>}
    </p>
  );
}

/** Review line: Thai-store score only, and it says so. */
export function xboxReviewText(g: XboxGame, lang: Locale, t: XboxText): string {
  if (g.rating.stars === null || g.rating.count === null) return t.reviewUnconfirmed;
  const n = new Intl.NumberFormat(lang === "th" ? "th-TH" : "en-GB").format(g.rating.count);
  return fill(t.reviewStore, { stars: g.rating.stars.toFixed(1), n });
}

/** "รวมใน Game Pass <plan>" – plan names as the store wording; an id-only entry shows just "Game Pass". */
export function passBadgeText(g: XboxGame, t: XboxText): string | null {
  if (!g.gamePass.length) return null;
  const plans = g.gamePass.filter((n) => !n.startsWith("pass:"));
  return plans.length ? fill(t.passBadge, { plan: plans.join(" / ") }) : t.passBadgeGeneric;
}
