import type { ThPrice as Price } from "@/lib/editions";
import { formatBaht } from "@/lib/money";
import { fill, formatDate, thaiDateOf } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import s from "@/app/[lang]/games/games.module.css";

export type ThPriceText = { free: string; priceUnconfirmed: string; originalPrice: string; discountAria: string; saleUntil: string };

/** Thai eShop price for a Switch 2 game: free / ฿2,430 / sale (new + struck old + -xx% [+ until date]). Never invents a price. */
export function ThPrice({ price, lang, t, showUntil = false }: { price: Price | null; lang: Locale; t: ThPriceText; showUntil?: boolean }) {
  if (!price) return <p className={s.price}>{t.priceUnconfirmed}</p>;
  if (price.kind === "free") return <p className={s.price}><strong>{t.free}</strong></p>;
  const onSale = price.regular != null && price.regular > price.amount && (price.discountPercent ?? 0) > 0;
  return (
    <p className={s.price}>
      <strong>{formatBaht(price.amount)}</strong>
      {onSale && (
        <>
          {" "}
          <s aria-label={fill(t.originalPrice, { price: formatBaht(price.regular!) })}>{formatBaht(price.regular!)}</s>{" "}
          <span className="badge badge-red" aria-label={fill(t.discountAria, { percent: price.discountPercent! })}>-{price.discountPercent}%</span>
          {showUntil && price.saleEndsAt && (
            <>{" "}<span className="badge">{fill(t.saleUntil, { date: formatDate(lang, thaiDateOf(price.saleEndsAt)) })}</span></>
          )}
        </>
      )}
    </p>
  );
}
