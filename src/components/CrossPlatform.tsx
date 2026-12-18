import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import { cheapestSlugs, type CrossGroup, type PlatformEntry, type PlatformKey } from "@/lib/cross-platform";
import { formatBaht } from "@/lib/money";
import { fill, formatDate, getDictionary, localeHref, type Locale } from "@/i18n";
import s from "@/app/[lang]/games/games.module.css";

type T = ReturnType<typeof getDictionary>["cross"];

function ThaiCell({ e, t }: { e: PlatformEntry; t: T }) {
  if (e.platform === "switch2") {
    const v = e.thaiAny ?? null;
    return (
      <>
        <span className={v === true ? "badge badge-ok" : v === false ? "badge" : "badge badge-warn"}>{v === true ? t.thaiAny : v === false ? t.thaiNone : t.unconfirmed}</span>
        {v !== null && <small style={{ display: "block", fontSize: "0.85em" }}>{t.thaiNotSplit}</small>}
      </>
    );
  }
  const one = (label: string, v: boolean | null) => (
    <li>
      {label}: <span className={v === true ? "badge badge-ok" : v === false ? "badge" : "badge badge-warn"}>{v === true ? t.yes : v === false ? t.no : t.unconfirmed}</span>
    </li>
  );
  return (
    <ul className={s.crossMini}>
      {one(t.thaiText, e.thai.text)}
      {one(t.thaiVoice, e.thai.voice)}
    </ul>
  );
}

function FormatCell({ e, t }: { e: PlatformEntry; t: T }) {
  const items: [string, string][] = [];
  if (e.physical === "cartridge") items.push([t.cartridgePending, "badge badge-warn"]);
  if (e.physical === "disc") items.push([t.discPending, "badge badge-warn"]);
  if (e.digital) items.push([t.digital, "badge"]);
  if (!items.length) return <span className="badge badge-warn">{t.unconfirmed}</span>;
  return (
    <div className={s.badges} style={{ marginTop: 0 }}>
      {items.map(([label, cls]) => <span key={label} className={cls}>{label}</span>)}
    </div>
  );
}

/** "เล่นได้บนเครื่องไหนบ้าง": same-game comparison across Switch 2 / PS5 / PC. Renders nothing when the game has no group. */
export function CrossPlatform({ group, currentSlug, lang }: { group: CrossGroup | null; currentSlug: string; lang: Locale }) {
  if (!group) return null;
  const t = getDictionary(lang).cross;
  const cheapest = cheapestSlugs(group);
  return (
    <section className={s.cross} aria-labelledby="cross-h" data-testid="cross-platform">
      <h2 id="cross-h">{t.heading}</h2>
      <p className={s.note}>{t.intro}</p>
      <div className={s.crossScroll} role="region" aria-label={t.heading} tabIndex={0}>
        <table className={s.crossTable}>
          <caption className="sr-only">{fill(t.tableCaption, { title: group.title })}</caption>
          <thead>
            <tr>
              <th scope="col">{t.colPlatform}</th>
              <th scope="col">{t.colPrice}</th>
              <th scope="col">{t.colThai}</th>
              <th scope="col">{t.colFormat}</th>
              <th scope="col">{t.colLink}</th>
            </tr>
          </thead>
          <tbody>
            {group.entries.map((e) => (
              <tr key={e.slug} aria-current={e.slug === currentSlug ? "page" : undefined} data-platform-row={e.platform}>
                <th scope="row">{t.platforms[e.platform as PlatformKey]}</th>
                <td>
                  {e.baht == null ? (
                    <span className="badge badge-warn">{t.unconfirmed}</span>
                  ) : (
                    <>
                      <strong>{e.baht === 0 ? t.free : formatBaht(e.baht)}</strong>
                      {cheapest.has(e.slug) && <> <span className="badge badge-ok">{t.cheapest}</span></>}
                      {e.store && e.priceDate && (
                        <small className={s.crossSmall}>{fill(t.priceAt, { store: t.stores[e.store], date: formatDate(lang, e.priceDate.slice(0, 10)) })}</small>
                      )}
                    </>
                  )}
                </td>
                <td><ThaiCell e={e} t={t} /></td>
                <td><FormatCell e={e} t={t} /></td>
                <td>
                  {e.slug === currentSlug ? (
                    <span className="badge">{t.current}</span>
                  ) : (
                    <Link className={s.link} href={localeHref(lang, gameHref(e.slug))}>{t.open}<span className="sr-only"> – {t.platforms[e.platform as PlatformKey]}</span></Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cheapest.size > 0 && <p className={s.note}>{t.cheapestNote}</p>}
    </section>
  );
}
