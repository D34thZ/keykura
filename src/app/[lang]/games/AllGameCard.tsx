import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import type { SlimGame } from "@/lib/all-games-filter";
import { ThPrice } from "@/components/ThPrice";
import { formatDate } from "@/i18n/format";
import { localeHref, type Locale } from "@/i18n/config";
import type { Dictionary, Plain } from "@/i18n";
import s from "./games.module.css";

export function AllGameCard({ game, index, lang, l, t }: { game: SlimGame; index: number; lang: Locale; l: Dictionary["list"]; t: Plain<Dictionary["allGames"]> }) {
  const initials = game.t.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
  const price =
    game.pr == null
      ? null
      : game.pr === 0
        ? ({ kind: "free" } as const)
        : ({ kind: "paid", amount: game.pr, regular: game.o ?? null, discountPercent: game.x ?? null, saleEndsAt: null } as const);
  return (
    <li className={s.card}>
      <div className={s.cover} aria-hidden="true" style={{ ["--h" as string]: (index * 47) % 360 }}>
        <span>{initials}</span>
      </div>
      <div className={s.body}>
        <h2><Link href={localeHref(lang, gameHref(game.s))}>{game.t}</Link></h2>
        {game.d && (
          <p>
            {l.released} <time dateTime={game.d}>{formatDate(lang, game.d)}</time>
          </p>
        )}
        {game.p === "edition" && <p>{t.upgradePrice}</p>}
        <ThPrice price={price} lang={lang} t={l} />
        <div className={s.badges}>
          {/* platform is text, never colour alone */}
          <span className="badge badge-red">{t.platforms[game.p]}</span>
          {game.th && <span className="badge badge-ok">{t.thaiBadge}</span>}
        </div>
      </div>
    </li>
  );
}
