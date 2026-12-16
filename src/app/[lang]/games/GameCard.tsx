import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import { type Game, formatThaiDate, hasCartridge } from "@/lib/games";
import s from "./games.module.css";

export function GameCard({ game, index }: { game: Game; index: number }) {
  const initials = game.title.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
  return (
    <li className={s.card}>
      <div className={s.cover} aria-hidden="true" style={{ ["--h" as string]: (index * 47) % 360 }}>
        <span>{initials}</span>
      </div>
      <div className={s.body}>
        <h3><Link href={gameHref(game.slug)}>{game.title}</Link></h3>
        <p>{game.publisher}</p>
        <p>
          วางจำหน่าย <time dateTime={game.releaseDateTh}>{formatThaiDate(game.releaseDateTh)}</time>
        </p>
        <div className={s.badges}>
          {hasCartridge(game) ? (
            <span className="badge badge-warn">ตลับ · รอยืนยัน</span>
          ) : (
            <span className="badge badge-red">ไม่มีตลับในไทย</span>
          )}
          {game.formats.includes("digital") && <span className="badge">ดาวน์โหลด</span>}
        </div>
      </div>
    </li>
  );
}
