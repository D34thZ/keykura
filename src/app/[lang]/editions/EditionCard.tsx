import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import { type Edition, formatUsd, hasBox } from "@/lib/editions";
import { fill } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { Dictionary, Plain } from "@/i18n";
import { localeHref } from "@/i18n/config";
import s from "../games/games.module.css";

export function EditionCard({ edition, index, lang, l, t }: { edition: Edition; index: number; lang: Locale; l: Dictionary["list"]; t: Plain<Dictionary["editionsPage"]> }) {
  const initials = edition.title.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
  const up = edition.price?.upgrade;
  return (
    <li className={s.card}>
      <div className={s.cover} aria-hidden="true" style={{ ["--h" as string]: (index * 47) % 360 }}>
        <span>{initials}</span>
      </div>
      <div className={s.body}>
        <h3><Link href={localeHref(lang, gameHref(edition.slug))}>{edition.title}</Link></h3>
        <p>{edition.publisher}</p>
        <div className={s.badges}>
          {!up && <span className="badge">{t.upgradeUnconfirmed}</span>}
          {up?.kind === "free" && <span className="badge badge-ok">{t.upgradeFree}</span>}
          {up?.kind === "paid" && <span className="badge badge-red">{fill(t.upgradePaid, { usd: formatUsd(up.amount) })}</span>}
        </div>
        {edition.price?.freeWith && <p>{fill(t.freeFor, { what: edition.price.freeWith })}</p>}
        <div className={s.badges}>
          {hasBox(edition) && <span className="badge badge-warn">{l.editionBoxPending}</span>}
          {edition.formats.includes("digital") && <span className="badge">{l.download}</span>}
        </div>
      </div>
    </li>
  );
}
