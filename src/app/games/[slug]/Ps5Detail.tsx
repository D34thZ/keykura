import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import type { CatalogEntry } from "@/lib/catalog";
import { formatThaiDate } from "@/lib/games";
import { type Ps5Game, platformLabel, thaiBadges } from "@/lib/ps5";
import s from "../games.module.css";

const SITE = "https://keykura.com";

function ThaiRow({ label, value }: { label: string; value: boolean | null }) {
  const [text, cls] = value === true ? ["มี", "badge badge-ok"] : value === false ? ["ไม่มี", "badge"] : ["ยังไม่ยืนยัน", "badge badge-warn"];
  return (
    <li><span>{label}</span><span className={cls}>{text}</span></li>
  );
}

export function Ps5Detail({ game: g, more }: { game: Ps5Game; more: CatalogEntry[] }) {
  const platforms = g.platforms.includes("PS4") ? ["PlayStation 5", "PlayStation 4"] : ["PlayStation 5"];
  const ld = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: g.title,
    publisher: { "@type": "Organization", name: g.publisher },
    gamePlatform: platforms,
    datePublished: g.releaseDate,
    url: `${SITE}/games/${g.slug}`,
  }).replace(/</g, "\\u003c");

  return (
    <section className={`container ${s.page}`} data-platform="playstation">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      <nav aria-label="breadcrumb" className={s.crumbs}>
        <ol>
          <li><Link href="/">หน้าแรก</Link></li>
          <li><Link href="/playstation">เกม PS5</Link></li>
          <li aria-current="page">{g.title}</li>
        </ol>
      </nav>

      <span className="eyebrow">{g.platforms.join(" · ")}</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em", overflowWrap: "anywhere" }}>{g.title}</h1>
      <div className={s.meta}>
        <p>ผู้จัดจำหน่าย: {g.publisher}</p>
        <p>
          วางจำหน่าย: <time dateTime={g.releaseDate}>{formatThaiDate(g.releaseDate)}</time>
        </p>
        <p>แพลตฟอร์ม: {platformLabel(g)}</p>
      </div>

      <div className={s.detail}>
        <div className={s.panel}>
          <h2>ภาษาไทย</h2>
          <ul className={s.unknown}>
            <ThaiRow label="ข้อความ" value={g.thai.text} />
            <ThaiRow label="เสียง" value={g.thai.voice} />
          </ul>
          <div className={s.badges}>
            {thaiBadges(g).map((b) => <span key={b.label} className={b.tone === "ok" ? "badge badge-ok" : b.tone === "unknown" ? "badge badge-warn" : "badge"}>{b.label}</span>)}
          </div>
          {g.thaiVersion && (
            <p className={s.note}>
              ชื่อสินค้าบน PlayStation Thailand ระบุว่าเป็นฉบับภาษาไทย: <strong>{g.productName}</strong>
            </p>
          )}
          {g.languagesRaw && (
            <details className={s.details}>
              <summary>รายการภาษาทั้งหมดตามต้นฉบับ</summary>
              <p>{g.languagesRaw}</p>
            </details>
          )}
        </div>

        <div className={s.panel}>
          <h2>ขายแบบไหนในไทย</h2>
          <ul className={s.unknown}>
            <li><span>แผ่นเกม</span><span className="badge badge-warn">ยังไม่ยืนยัน</span></li>
            <li><span>ดิจิทัล</span><span className="badge badge-warn">ยังไม่ยืนยัน</span></li>
          </ul>
          <p className={s.note}>หน้าของ PlayStation Thailand ไม่ได้ระบุรูปแบบการขายรายเกม เราจึงไม่เดา</p>
        </div>

        <div className={s.panel}>
          <h2>ยังไม่มีข้อมูล</h2>
          <ul className={s.unknown}>
            {["ราคาในไทย", "แนวเกม"].map((k) => (
              <li key={k}><span>{k}</span><span className="badge">ยังไม่ยืนยัน</span></li>
            ))}
          </ul>
        </div>

        <div className={s.panel}>
          <h2>แหล่งข้อมูล</h2>
          <ul className={s.srcList}>
            <li>
              <a className={s.link} href={g.sourceUrl} target="_blank" rel="noopener">PlayStation Thailand – {g.title}</a> · ตรวจล่าสุด{" "}
              <time dateTime={g.checkedAt}>{formatThaiDate(g.checkedAt)}</time>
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
              if (m.kind !== "ps5") return null;
              const initials = m.title.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
              return (
                <li key={m.slug} className={s.card}>
                  <div className={s.cover} aria-hidden="true" style={{ ["--h" as string]: (i * 47) % 360 }}><span>{initials}</span></div>
                  <div className={s.body}>
                    <h3><Link href={gameHref(m.slug)}>{m.title}</Link></h3>
                    <p>{m.publisher}</p>
                    <div className={s.badges}>
                      <span className="badge badge-red">{platformLabel(m.ps5)}</span>
                      {thaiBadges(m.ps5).map((b) => <span key={b.label} className={b.tone === "ok" ? "badge badge-ok" : b.tone === "unknown" ? "badge badge-warn" : "badge"}>{b.label}</span>)}
                    </div>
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
