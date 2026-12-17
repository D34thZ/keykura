import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import { formatDate } from "@/i18n/format";
import { localeHref, type Locale } from "@/i18n/config";
import type { Dictionary, Plain } from "@/i18n";
import { ThPrice } from "@/components/ThPrice";
import { fill } from "@/i18n/format";
import { type Ps5Game, platformLabel, psPrice, thaiBadges } from "@/lib/ps5";
import s from "../games/games.module.css";

const TONE = { ok: "badge badge-ok", none: "badge", unknown: "badge badge-warn" } as const;

export function Ps5Card({ game, index, lang, l, t, cross }: { game: Ps5Game; index: number; lang: Locale; l: Dictionary["list"]; t: Plain<Dictionary["ps5"]>; cross?: string }) {
  const initials = game.title.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
  const price = psPrice(game.slug);
  return (
    <li className={s.card}>
      <div className={s.cover} aria-hidden="true" style={{ ["--h" as string]: (index * 47) % 360 }}>
        <span>{initials}</span>
      </div>
      <div className={s.body}>
        <h2><Link href={localeHref(lang, gameHref(game.slug))}>{game.title}</Link></h2>
        <p>{game.publisher}</p>
        <p>
          {l.released} <time dateTime={game.releaseDate}>{formatDate(lang, game.releaseDate)}</time>
        </p>
        <ThPrice price={price?.main?.price ?? null} lang={lang} t={l} />
        <div className={s.badges}>
          <span className="badge badge-red">{platformLabel(game)}</span>
          {thaiBadges(game).map((b) => <span key={b.key} className={TONE[b.tone]}>{t.badges[b.key]}</span>)}
          {price?.psPlus.map((tier) => <span key={tier} className="badge badge-ok">{fill(t.plusBadge, { tier })}</span>)}
        </div>
        {cross && <div className={s.badges}><span className="badge badge-ok">{cross}</span></div>}
      </div>
    </li>
  );
}
