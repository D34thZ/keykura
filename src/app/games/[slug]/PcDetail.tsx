import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import type { CatalogEntry } from "@/lib/catalog";
import { formatThaiDate } from "@/lib/games";
import { type PcGame, formatBaht, pcPublisher, pcThaiBadge, priceDate, priceStats } from "@/lib/pc";
import { PcPrice, reviewText } from "@/components/PcPrice";
import s from "../games.module.css";

const SITE = "https://keykura.com";

function ThaiRow({ label, value }: { label: string; value: boolean | null }) {
  const [text, cls] = value === true ? ["มี", "badge badge-ok"] : value === false ? ["ไม่มี", "badge"] : ["ยังไม่ยืนยัน", "badge badge-warn"];
  return <li><span>{label}</span><span className={cls}>{text}</span></li>;
}

export function PcDetail({ game: g, more }: { game: PcGame; more: CatalogEntry[] }) {
  const thaiPrice = g.price && !g.price.free && g.price.currency === "THB" ? g.price.final : null;
  const ldObj: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: g.title,
    publisher: { "@type": "Organization", name: pcPublisher(g) },
    gamePlatform: "PC",
    url: `${SITE}/games/${g.slug}`,
  };
  if (g.releaseDate) ldObj.datePublished = g.releaseDate;
  if (thaiPrice !== null) ldObj.offers = { "@type": "Offer", price: thaiPrice, priceCurrency: "THB", url: g.sourceUrl };
  const ld = JSON.stringify(ldObj).replace(/</g, "\\u003c");
  const checked = <time dateTime={g.checkedAt}>{formatThaiDate(g.checkedAt)}</time>;
  const priceDay = <time dateTime={priceDate(g)}>{formatThaiDate(priceDate(g))}</time>;
  const stats = priceStats(g);
  const b = pcThaiBadge(g);

  return (
    <section className={`container ${s.page}`} data-platform="pc">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      <nav aria-label="breadcrumb" className={s.crumbs}>
        <ol>
          <li><Link href="/">หน้าแรก</Link></li>
          <li><Link href="/pc">เกม PC</Link></li>
          <li aria-current="page">{g.title}</li>
        </ol>
      </nav>

      <span className="eyebrow">PC · Steam</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em", overflowWrap: "anywhere" }}>{g.title}</h1>
      <div className={s.meta}>
        <p>ผู้พัฒนา: {g.developers.join(", ") || "ยังไม่ยืนยัน"}</p>
        <p>แพลตฟอร์ม: PC (Steam)</p>
      </div>

      <div className={s.detail}>
        <div className={s.panel}>
          <h2>ภาษาไทย</h2>
          <ul className={s.unknown}>
            <ThaiRow label="หน้าจอ/ข้อความ" value={g.thai.interface} />
            <ThaiRow label="เสียง" value={g.thai.audio} />
          </ul>
          <div className={s.badges}><span className={b.ok ? "badge badge-ok" : "badge"}>{b.label}</span></div>
          {g.languagesRaw && (
            <details className={s.details}>
              <summary>รายการภาษาทั้งหมดตามต้นฉบับ</summary>
              <p>{g.languagesRaw}</p>
            </details>
          )}
        </div>

        <div className={s.panel}>
          <h2>ราคา Steam ไทย</h2>
          <PcPrice game={g} />
          <p className={s.note}>ราคา Steam ไทย ณ {priceDay} · ราคาเปลี่ยนได้</p>
          {stats.lowest && (
            <p className={s.note}>
              ราคาต่ำสุดที่ Keykura บันทึก: {formatBaht(stats.lowest.price)} (<time dateTime={stats.lowest.date}>{formatThaiDate(stats.lowest.date)}</time>)
            </p>
          )}
          {stats.since && (
            <p className={s.note}>
              {stats.lowest ? "เริ่มบันทึกเมื่อ" : "เริ่มบันทึกราคาเมื่อ"} <time dateTime={stats.since}>{formatThaiDate(stats.since)}</time>
            </p>
          )}
        </div>

        <div className={s.panel}>
          <h2>รีวิว Steam</h2>
          <p title={g.reviews ? `Steam: ${g.reviews.summary}` : undefined}>{reviewText(g)}</p>
          {g.reviews && <p className={s.note}>ระดับตามต้นฉบับ: {g.reviews.summary}</p>}
        </div>

        <div className={s.panel}>
          <h2>ข้อมูลเกม</h2>
          <ul className={s.unknown}>
            <li><span>ผู้พัฒนา</span><span>{g.developers.join(", ") || "ยังไม่ยืนยัน"}</span></li>
            <li><span>ผู้จัดจำหน่าย</span><span>{g.publishers.join(", ") || "ยังไม่ยืนยัน"}</span></li>
            <li>
              <span>วันวางจำหน่าย</span>
              <span>
                {g.releaseDate ? <time dateTime={g.releaseDate}>{formatThaiDate(g.releaseDate)}</time> : g.releaseDateRaw ?? "ยังไม่ยืนยัน"}
              </span>
            </li>
          </ul>
        </div>

        <div className={s.panel}>
          <h2>ขายแบบไหน</h2>
          <ul className={s.unknown}>
            <li><span>ดิจิทัลบน Steam</span><span className="badge badge-ok">มี (ตามหน้า Steam)</span></li>
            <li><span>แผ่น PC ในไทย</span><span className="badge badge-warn">ยังไม่ยืนยัน</span></li>
          </ul>
        </div>

        <div className={s.panel}>
          <h2>แหล่งข้อมูล</h2>
          <ul className={s.srcList}>
            <li>
              <a className={s.link} href={g.sourceUrl} target="_blank" rel="noopener">Steam – {g.title}</a> · ตรวจล่าสุด {checked}
            </li>
          </ul>
        </div>

        <p><Link className={s.report} href="/about#report">เจอข้อมูลผิด?</Link></p>
      </div>

      {more.length > 0 && (
        <div className={s.more}>
          <h2>เกมจากผู้จัดจำหน่ายเดียวกัน</h2>
          <ul className={s.grid}>
            {more.map((m, i) => {
              if (m.kind !== "pc") return null;
              const initials = m.title.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
              const mb = pcThaiBadge(m.pc);
              return (
                <li key={m.slug} className={s.card}>
                  <div className={s.cover} aria-hidden="true" style={{ ["--h" as string]: (i * 47) % 360 }}><span>{initials}</span></div>
                  <div className={s.body}>
                    <h3><Link href={gameHref(m.slug)}>{m.title}</Link></h3>
                    <p>{m.publisher}</p>
                    <PcPrice game={m.pc} />
                    <div className={s.badges}><span className={mb.ok ? "badge badge-ok" : "badge"}>{mb.label}</span></div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
