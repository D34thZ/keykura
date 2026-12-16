import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import { type PcGame, pcThaiBadge } from "@/lib/pc";
import { PcPrice, reviewText } from "@/components/PcPrice";
import s from "../games/games.module.css";

export function PcCard({ game, index }: { game: PcGame; index: number }) {
  const initials = game.title.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
  const b = pcThaiBadge(game);
  const dev = game.developers.join(", ");
  const pub = game.publishers.join(", ");
  return (
    <li className={s.card}>
      <div className={s.cover} aria-hidden="true" style={{ ["--h" as string]: (index * 47) % 360 }}>
        <span>{initials}</span>
      </div>
      <div className={s.body}>
        <h3><Link href={gameHref(game.slug)}>{game.title}</Link></h3>
        <p>{dev === pub || !pub ? dev : `${dev} · ${pub}`}</p>
        <PcPrice game={game} />
        {game.reviews && <p title={`Steam: ${game.reviews.summary}`}>{reviewText(game)}</p>}
        <div className={s.badges}>
          <span className={b.ok ? "badge badge-ok" : "badge"}>{b.label}</span>
        </div>
      </div>
    </li>
  );
}
