import { type PcGame, formatBaht } from "@/lib/pc";
import s from "@/app/[lang]/games/games.module.css";

/** Price block shared by the PC card and detail page. Never invents a price. */
export function PcPrice({ game }: { game: PcGame }) {
  const p = game.price;
  if (!p) return <p className={s.price}>ราคา: ยังไม่ยืนยัน</p>;
  if (p.free) return <p className={s.price}><strong>เล่นฟรี</strong></p>;
  return (
    <p className={s.price}>
      <strong>{formatBaht(p.final)}</strong>
      {p.discountPercent > 0 && (
        <>
          {" "}
          <s aria-label={`ราคาเดิม ${formatBaht(p.initial)}`}>{formatBaht(p.initial)}</s>{" "}
          <span className="badge badge-red">-{p.discountPercent}%</span>
        </>
      )}
    </p>
  );
}

export function reviewText(g: PcGame): string {
  return g.reviews ? `รีวิวบวก ${g.reviews.positivePct}% จาก ${new Intl.NumberFormat("th-TH").format(g.reviews.total)} รีวิว` : "รีวิว: ยังไม่ยืนยัน";
}
