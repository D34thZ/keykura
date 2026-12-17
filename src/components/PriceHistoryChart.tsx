// Server component: the whole chart is plain SVG drawn on the server – no client JS, no dependency.
// The range buttons are ordinary links (?range=3m|6m|1y|all), read from the URL by the Suspense wrapper below.
import { Suspense } from "react";
import { formatDate, getDictionary, localeHref, type Locale } from "@/i18n";
import { formatBaht } from "@/lib/money";
import {
  RANGES, SEASON_MIN_DAYS, buildChart, checkedDays, clipPoints, computeStats, hasEnoughData, parseRange,
  rangeAvailable, spanDays, tableRows, totalMissingDays, type Range, type Series,
} from "@/lib/price-history";
import { seriesFor, type HistorySource } from "@/lib/price-history-data";
import s from "./PriceHistory.module.css";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export type PriceHistoryProps = {
  lang: Locale;
  source: HistorySource;
  /** Steam appid / eShop nsuid / PS Store productId */
  id: string | number | null | undefined;
  /** Thai-style path of the game page, e.g. "/games/mario-kart-world" */
  path: string;
  /** unique per chart on a page (used for the #anchor of the range links) */
  anchor: string;
  heading?: "heading" | "headingUpgrade" | "headingGame";
  searchParams: SearchParams;
};

/** Price history for one game under its price panel. Renders nothing when nothing was recorded. */
export function PriceHistory({ searchParams, heading = "heading", ...p }: PriceHistoryProps) {
  const series = seriesFor(p.source, p.id);
  if (!series) return null;
  const common = { lang: p.lang, series, path: p.path, anchor: p.anchor, heading };
  if (!hasEnoughData(series)) return <PriceHistoryChart {...common} range="all" />;
  // Static HTML shows the full range; ?range=… is read at request time inside Suspense.
  return (
    <Suspense fallback={<PriceHistoryChart {...common} range="all" />}>
      <Ranged {...common} searchParams={searchParams} />
    </Suspense>
  );
}

async function Ranged({ searchParams, ...rest }: Omit<ChartProps, "range"> & { searchParams: SearchParams }) {
  const range = parseRange((await searchParams).range);
  return <PriceHistoryChart {...rest} range={range} />;
}

type ChartProps = { lang: Locale; series: Series; path: string; anchor: string; heading: "heading" | "headingUpgrade" | "headingGame"; range: Range };

export function PriceHistoryChart({ lang, series, path, anchor, heading, range }: ChartProps) {
  const h = getDictionary(lang).history;
  const title = h[heading];
  const first = series.points[0].date;

  if (!hasEnoughData(series)) {
    return (
      <div className={s.box} id={anchor}>
        <h3>{title}</h3>
        <p className={s.note}>{h.notEnough(formatDate(lang, first), checkedDays(series))}</p>
      </div>
    );
  }

  const shown = clipPoints(series, range);
  const activeRange: Range = rangeAvailable(series, range) ? range : "all";
  const g = buildChart(shown);
  const stats = computeStats(series.rows)!;
  const last = shown[shown.length - 1];
  const missing = totalMissingDays(shown);
  const hasDropInRange = g.drops.length > 0;
  const closed = RANGES.filter((r) => !rangeAvailable(series, r));
  const baht = formatBaht;
  const label = h.ariaLabel({
    from: formatDate(lang, shown[0].date), to: formatDate(lang, last.date), latest: baht(last.final),
    lowest: baht(stats.lowest.price), highest: baht(stats.highest.price), drops: stats.drops,
  });
  const rows = tableRows(shown);

  return (
    <div className={s.box} id={anchor}>
      <h3>{title}</h3>

      <nav aria-label={h.rangeLabel} className={s.ranges}>
        <span className={s.label}>{h.rangeLabel}:</span>
        {RANGES.map((r) =>
          rangeAvailable(series, r) ? (
            <a key={r} className={s.range} href={`${localeHref(lang, path)}?range=${r}#${anchor}`} aria-current={activeRange === r ? "true" : undefined}>
              {h.ranges[r]}
            </a>
          ) : (
            <span key={r} className={s.range} aria-disabled="true">{h.ranges[r]}</span>
          ),
        )}
      </nav>
      {closed.length > 0 && (
        <p className={s.note}>
          {h.rangeUnavailableIntro}: {closed.map((r) => h.rangeUnavailable(h.ranges[r], spanDays(series) + 1)).join(" · ")}
        </p>
      )}

      <figure className={s.figure}>
        <div className={s.chart}>
          <svg className={s.svg} viewBox={`0 0 ${g.width} ${g.height}`} role="img" aria-label={label}>
            {g.yTicks.map((t) => (
              <g key={t.value}>
                <line className={s.grid} x1={g.plot.x0} x2={g.plot.x1} y1={t.y} y2={t.y} />
                <text x={g.plot.x0 - 6} y={t.y + 4} textAnchor="end">{t.value.toLocaleString("en-US")}</text>
              </g>
            ))}
            <line className={s.axis} x1={g.plot.x0} x2={g.plot.x1} y1={g.plot.y1} y2={g.plot.y1} />
            {g.xTicks.map((t, i) => (
              <text key={t.date} x={t.x} y={g.plot.y1 + 16} textAnchor={i === 0 ? "start" : i === g.xTicks.length - 1 ? "end" : "middle"}>
                {formatDate(lang, t.date)}
              </text>
            ))}
            <text x={g.plot.x0} y={g.height - 4} textAnchor="start">{h.axisBaht}</text>
            {g.showRegular && <path className={s.regular} d={g.regularSolid} />}
            {g.showRegular && g.regularGap && <path className={s.regularGap} d={g.regularGap} />}
            <path className={s.final} d={g.finalSolid} />
            {g.finalGap && <path className={s.gap} d={g.finalGap} />}
            {g.drops.map((d) => (
              <circle key={d.date} className={s.drop} cx={d.x} cy={d.y} r={4}>
                <title>{`${formatDate(lang, d.date)}: ${baht(d.price)} (${h.dropMark})`}</title>
              </circle>
            ))}
          </svg>
        </div>
        <figcaption>
          {h.caption(formatDate(lang, shown[0].date), formatDate(lang, last.date), shown.length)}
          {missing > 0 && <> · {h.gapNote(missing)}</>}
        </figcaption>
        <ul className={s.legend}>
          <li><svg viewBox="0 0 26 12" aria-hidden="true"><line x1="0" x2="26" y1="6" y2="6" className={s.final} /></svg>{h.legendFinal}</li>
          {g.showRegular && <li><svg viewBox="0 0 26 12" aria-hidden="true"><line x1="0" x2="26" y1="6" y2="6" className={s.regular} /></svg>{h.legendRegular}</li>}
          {missing > 0 && <li><svg viewBox="0 0 26 12" aria-hidden="true"><line x1="0" x2="26" y1="6" y2="6" className={s.gap} /></svg>{h.legendGap}</li>}
          {hasDropInRange && <li><svg viewBox="0 0 26 12" aria-hidden="true"><circle cx="13" cy="6" r="4" className={s.drop} /></svg>{h.legendDrop}</li>}
        </ul>
      </figure>

      <p className={s.note} style={{ fontWeight: 600, marginTop: 14 }}>{h.statsHeading}</p>
      <ul className={s.stats}>
        <li><span>{h.lowest}</span><b>{baht(stats.lowest.price)} · <time dateTime={stats.lowest.date}>{formatDate(lang, stats.lowest.date)}</time></b></li>
        <li><span>{h.highest}</span><b>{baht(stats.highest.price)} · <time dateTime={stats.highest.date}>{formatDate(lang, stats.highest.date)}</time></b></li>
        {stats.drops > 0 ? (
          <>
            <li><span>{h.drops}</span><b>{stats.drops} {h.times}</b></li>
            {stats.maxDiscount && <li><span>{h.maxDiscount}</span><b>-{stats.maxDiscount.pct}% · <time dateTime={stats.maxDiscount.date}>{formatDate(lang, stats.maxDiscount.date)}</time></b></li>}
            {stats.lastDrop && <li><span>{h.lastDrop}</span><b>{baht(stats.lastDrop.from)} → {baht(stats.lastDrop.to)} · <time dateTime={stats.lastDrop.date}>{formatDate(lang, stats.lastDrop.date)}</time></b></li>}
          </>
        ) : (
          <li><span>{h.noDrop}</span></li>
        )}
      </ul>
      {spanDays(series) < SEASON_MIN_DAYS && <p className={s.note}>{h.seasonNote}</p>}

      <details className={s.tableWrap}>
        <summary className={s.summary}>{h.tableSummary}</summary>
        <table className={s.table}>
          <caption>{h.tableNote}</caption>
          <thead>
            <tr>
              <th scope="col">{h.colDate}</th>
              <th scope="col" className={s.num}>{h.colFinal}</th>
              <th scope="col" className={s.num}>{h.colRegular}</th>
              <th scope="col" className={s.num}>{h.colDiscount}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) =>
              r.kind === "gap" ? (
                <tr key={`g${r.from}`} className={s.gapRow}>
                  <td colSpan={4}>{h.gapRow(formatDate(lang, r.from), formatDate(lang, r.to), r.days)}</td>
                </tr>
              ) : (
                <tr key={r.p.date}>
                  <td><time dateTime={r.p.date}>{formatDate(lang, r.p.date)}</time></td>
                  <td className={s.num}>{baht(r.p.final)}</td>
                  <td className={s.num}>{baht(r.p.regular)}</td>
                  <td className={s.num}>{r.p.pct > 0 ? `-${r.p.pct}%` : "–"}</td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </details>
    </div>
  );
}
