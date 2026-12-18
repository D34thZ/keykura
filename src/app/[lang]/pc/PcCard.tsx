import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import { type PcGame, pcThaiBadge } from "@/lib/pc";
import { PcPrice, reviewText, type PcText } from "@/components/PcPrice";
import { localeHref, type Locale } from "@/i18n/config";
import { GameCover } from "@/components/GameCover";
import s from "../games/games.module.css";

export function PcCard({ game, index, lang, t, cross }: { game: PcGame; index: number; lang: Locale; t: PcText; cross?: string }) {
  const b = pcThaiBadge(game);
  const dev = game.developers.join(", ");
  const pub = game.publishers.join(", ");
  return (
    <li className={s.card}>
      <GameCover image={game.image} title={game.title} lang={lang} index={index} />
      <div className={s.body}>
        <h2><Link href={localeHref(lang, gameHref(game.slug))}>{game.title}</Link></h2>
        <p>{dev === pub || !pub ? dev : `${dev} · ${pub}`}</p>
        <PcPrice game={game} t={t} />
        {game.reviews && <p title={`Steam: ${game.reviews.summary}`}>{reviewText(game, lang, t)}</p>}
        <div className={s.badges}>
          <span className={b.ok ? "badge badge-ok" : "badge"}>{t.badges[b.key]}</span>
        </div>
        {cross && <div className={s.badges}><span className="badge badge-ok">{cross}</span></div>}
      </div>
    </li>
  );
}
