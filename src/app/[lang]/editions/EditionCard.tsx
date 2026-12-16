import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import { type Edition, hasBox } from "@/lib/editions";
import { UpgradePrice } from "./UpgradePrice";
import { fill } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import type { Dictionary, Plain } from "@/i18n";
import { localeHref } from "@/i18n/config";
import s from "../games/games.module.css";

export function EditionCard({ edition, index, lang, l, t }: { edition: Edition; index: number; lang: Locale; l: Dictionary["list"]; t: Plain<Dictionary["editionsPage"]> }) {
  const initials = edition.title.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
  return (
    <li className={s.card}>
      <div className={s.cover} aria-hidden="true" style={{ ["--h" as string]: (index * 47) % 360 }}>
        <span>{initials}</span>
      </div>
      <div className={s.body}>
        <h3><Link href={localeHref(lang, gameHref(edition.slug))}>{edition.title}</Link></h3>
        <p>{edition.publisher}</p>
        <UpgradePrice price={edition.thPrice} lang={lang} t={t} />
        {edition.price?.freeWith && <p>{fill(t.freeFor, { what: edition.price.freeWith })}</p>}
        <div className={s.badges}>
          {hasBox(edition) && <span className="badge badge-warn">{l.editionBoxPending}</span>}
          {edition.formats.includes("digital") && <span className="badge">{l.download}</span>}
        </div>
      </div>
    </li>
  );
}
