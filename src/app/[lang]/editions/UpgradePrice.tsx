import type { ThPrice } from "@/lib/editions";
import { formatBaht } from "@/lib/money";
import { fill, formatDate, thaiDateOf } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { Dictionary, Plain } from "@/i18n";
import s from "../games/games.module.css";

type T = Plain<Dictionary["editionsPage"]>;

/** Thai eShop upgrade price: free / ฿240 / sale (฿100 + struck ฿200 + -50% + until date). null = not confirmed. */
export function UpgradePrice({ price, lang, t }: { price: ThPrice | null; lang: Locale; t: T }) {
  if (!price) return <div className={s.badges}><span className="badge">{t.upgradeUnconfirmed}</span></div>;
  if (price.kind === "free") return <div className={s.badges}><span className="badge badge-ok">{t.upgradeFree}</span></div>;
  const onSale = price.regular != null && price.regular > price.amount;
  return (
    <div className={s.badges}>
      <span className="badge badge-red">{fill(t.upgradePaid, { price: formatBaht(price.amount) })}</span>
      {onSale && (
        <>
          <s aria-label={fill(t.regularPrice, { price: formatBaht(price.regular!) })}>{formatBaht(price.regular!)}</s>
          {price.discountPercent ? <span className="badge badge-warn" aria-label={fill(t.discountAria, { percent: price.discountPercent })}>-{price.discountPercent}%</span> : null}
          {price.saleEndsAt && (
            <span className="badge">{fill(t.saleUntil, { date: formatDate(lang, thaiDateOf(price.saleEndsAt)) })}</span>
          )}
        </>
      )}
    </div>
  );
}
