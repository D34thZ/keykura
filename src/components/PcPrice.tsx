import { type PcGame, formatBaht } from "@/lib/pc";
import { fill } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { Dictionary, Plain } from "@/i18n";
import s from "@/app/[lang]/games/games.module.css";

export type PcText = Plain<Dictionary["pc"]>;

/** Price block shared by the PC card and detail page. Never invents a price. Amounts stay in baht in both languages. */
export function PcPrice({ game, t }: { game: PcGame; t: PcText }) {
  const p = game.price;
  if (!p) return <p className={s.price}>{t.priceUnconfirmed}</p>;
  if (p.free) return <p className={s.price}><strong>{t.free}</strong></p>;
  return (
    <p className={s.price}>
      <strong>{formatBaht(p.final)}</strong>
      {p.discountPercent > 0 && (
        <>
          {" "}
          <s aria-label={fill(t.originalPrice, { price: formatBaht(p.initial) })}>{formatBaht(p.initial)}</s>{" "}
          <span className="badge badge-red">-{p.discountPercent}%</span>
        </>
      )}
    </p>
  );
}

export function reviewText(g: PcGame, lang: Locale, t: PcText): string {
  if (!g.reviews) return t.reviewUnconfirmed;
  const total = new Intl.NumberFormat(lang === "th" ? "th-TH" : "en-GB").format(g.reviews.total);
  return fill(t.reviewPositive, { pct: g.reviews.positivePct, total });
}
