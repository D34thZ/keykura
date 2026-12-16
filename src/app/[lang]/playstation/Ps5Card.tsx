import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import { formatThaiDate } from "@/lib/games";
import { type Ps5Game, platformLabel, thaiBadges } from "@/lib/ps5";
import s from "../games/games.module.css";

const TONE = { ok: "badge badge-ok", none: "badge", unknown: "badge badge-warn" } as const;

export function Ps5Card({ game, index }: { game: Ps5Game; index: number }) {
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
          วางจำหน่าย <time dateTime={game.releaseDate}>{formatThaiDate(game.releaseDate)}</time>
        </p>
        <div className={s.badges}>
          <span className="badge badge-red">{platformLabel(game)}</span>
          {thaiBadges(game).map((b) => <span key={b.label} className={TONE[b.tone]}>{b.label}</span>)}
        </div>
      </div>
    </li>
  );
}
