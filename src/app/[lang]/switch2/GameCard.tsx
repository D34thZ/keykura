import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import { type Game, hasCartridge } from "@/lib/games";
import { ThPrice } from "@/components/ThPrice";
import { formatDate } from "@/i18n/format";
import { localeHref, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n";
import { GameCover } from "@/components/GameCover";
import s from "../games/games.module.css";

export function GameCard({ game, index, lang, l, cross, thai }: { game: Game; index: number; lang: Locale; l: Dictionary["list"]; cross?: string; thai?: "y" | "n" }) {
  return (
    <li className={s.card}>
      <GameCover image={game.image} title={game.title} lang={lang} index={index} />
      <div className={s.body}>
        <h2><Link href={localeHref(lang, gameHref(game.slug))}>{game.title}</Link></h2>
        <p>{game.publisher}</p>
        <p>
          {l.released} <time dateTime={game.releaseDateTh}>{formatDate(lang, game.releaseDateTh)}</time>
        </p>
        <ThPrice price={game.thPrice} lang={lang} t={l} />
        <div className={s.badges}>
          {game.thSalesStatus === "sales_termination" && <span className="badge badge-red">{l.salesTermination}</span>}
          {game.thSalesStatus === "pre_order" && <span className="badge badge-warn">{l.preOrder}</span>}
          {hasCartridge(game) ? (
            <span className="badge badge-warn">{l.cartridgePending}</span>
          ) : (
            <span className="badge badge-red">{l.noCartridge}</span>
          )}
          {game.formats.includes("digital") && <span className="badge">{l.download}</span>}
          {thai === "y" && <span className="badge badge-ok">{l.thaiBadge}</span>}
          {thai === "n" && <span className="badge">{l.noThaiBadge}</span>}
        </div>
        {cross && <div className={s.badges}><span className="badge badge-ok">{cross}</span></div>}
      </div>
    </li>
  );
}
