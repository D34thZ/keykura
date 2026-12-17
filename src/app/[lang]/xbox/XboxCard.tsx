import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import { type XboxGroup, baht, formatBaht, xboxPublisher, xboxThaiBadge } from "@/lib/xbox";
import { XboxPrice, passBadgeText, xboxReviewText, type XboxText } from "@/components/XboxPrice";
import { fill } from "@/i18n/format";
import { localeHref, type Locale } from "@/i18n/config";
import s from "../games/games.module.css";

/** One card per game. The price is the cheapest edition's (named); the other editions are listed in the details below. */
export function XboxCard({ group, index, lang, t, cross }: { group: XboxGroup; index: number; lang: Locale; t: XboxText; cross?: Record<string, string> }) {
  const g = group.main;
  const initials = group.title.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
  const thai = xboxThaiBadge(g);
  const pass = passBadgeText(g, t);
  const crossLabel = group.members.map((m) => cross?.[m.slug]).find(Boolean);
  const multi = group.members.length > 1;
  return (
    <li className={s.card}>
      <div className={s.cover} aria-hidden="true" style={{ ["--h" as string]: (index * 47) % 360 }}>
        <span>{initials}</span>
      </div>
      <div className={s.body}>
        <h2><Link href={localeHref(lang, gameHref(g.slug))}>{group.title}</Link></h2>
        <p>{xboxPublisher(g)}</p>
        {multi && baht(g) !== null && <p>{fill(t.editionPrice, { edition: g.title })}</p>}
        <XboxPrice game={g} t={t} />
        {g.rating.stars !== null && <p>{xboxReviewText(g, lang, t)}</p>}
        <div className={s.badges}>
          <span className={thai.ok ? "badge badge-ok" : "badge"}>{t.badges[thai.key]}</span>
          {pass && <span className="badge badge-ok">{pass}</span>}
          {g.firstParty && <span className="badge badge-red">{t.firstParty}</span>}
        </div>
        {crossLabel && <div className={s.badges}><span className="badge badge-ok">{crossLabel}</span></div>}
        {multi && (
          <details className={s.details}>
            <summary>{fill(t.otherEditions, { n: group.members.length })}</summary>
            <ul>
              {group.members.map((m) => (
                <li key={m.slug}>
                  <Link href={localeHref(lang, gameHref(m.slug))}>{m.title}</Link>
                  {" · "}
                  {m.price === null ? t.priceUnconfirmed : m.price.kind === "free" ? t.free : formatBaht(m.price.amount)}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </li>
  );
}
