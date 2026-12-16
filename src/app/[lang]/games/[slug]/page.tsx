import type { Metadata } from "next";
import { UntranslatedNote } from "@/components/UntranslatedNote";
import { langOf } from "@/i18n";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CATALOG, type CatalogEntry, gameHref, getEntry, samePublisher } from "@/lib/catalog";
import { PRICE_SOURCE_URL, formatUsd } from "@/lib/editions";
import { formatThaiDate } from "@/lib/games";
import { Ps5Detail } from "./Ps5Detail";
import { PcDetail } from "./PcDetail";
import { formatBaht } from "@/lib/pc";
import { platformLabel, thaiBadges } from "@/lib/ps5";
import s from "../games.module.css";

type NintendoEntry = Exclude<CatalogEntry, { kind: "ps5" | "pc" }>;
const SITE = "https://keykura.com";
const PLATFORM_GAME = "Nintendo Switch 2";
const PLATFORM_EDITION = "Switch 2 Edition (อัปเกรดจาก Switch 1)";

export function generateStaticParams() {
  return CATALOG.map((e) => ({ slug: e.slug }));
}

function releaseDate(e: NintendoEntry) {
  return e.kind === "game" ? e.game.releaseDateTh : e.edition.releaseDateTh;
}
function formatsOf(e: NintendoEntry) {
  return e.kind === "game" ? e.game.formats : e.edition.formats;
}
function displayTitle(e: NintendoEntry) {
  return e.kind === "game" ? e.title : e.edition.title;
}

export async function generateMetadata({ params }: PageProps<"/[lang]/games/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const e = getEntry(slug);
  if (!e) return {};
  if (e.kind === "ps5") {
    const g = e.ps5;
    const thai = thaiBadges(g).map((b) => b.label).join(" · ");
    const url = `/games/${e.slug}`;
    return {
      title: { absolute: `${g.title} – ภาษาไทยและข้อมูลบน ${platformLabel(g)} | Keykura` },
      description: [`${g.title} โดย ${g.publisher}`, `วางจำหน่าย ${formatThaiDate(g.releaseDate)}`, `${platformLabel(g)}`, thai, "ข้อมูลจาก PlayStation Thailand"].join(" · "),
      alternates: { canonical: url },
      openGraph: { url, title: `${g.title} – ${platformLabel(g)}` },
    };
  }
  if (e.kind === "pc") {
    const g = e.pc;
    const url = `/games/${e.slug}`;
    const thai = g.thai.interface ? "มีภาษาไทย" : g.thai.audio ? "มีเสียงไทย" : "ไม่มีภาษาไทย";
    const price = g.price ? (g.price.free ? "เล่นฟรี" : formatBaht(g.price.final)) : null;
    return {
      title: { absolute: `${g.title} – ภาษาไทยและราคาบน Steam | Keykura` },
      description: [`${g.title} โดย ${e.publisher}`, "PC (Steam)", thai, price && `ราคา Steam ไทย ${price}`, "ข้อมูลจาก Steam"].filter(Boolean).join(" · "),
      alternates: { canonical: url },
      openGraph: { url, title: `${g.title} – PC (Steam)` },
    };
  }
  const name = displayTitle(e);
  const parts = [`${name} โดย ${e.publisher}`];
  const date = releaseDate(e);
  if (date) parts.push(`วางจำหน่ายในไทย ${formatThaiDate(date)}`);
  const f = formatsOf(e);
  const box = e.kind === "edition" ? "กล่อง Switch 2 Edition" : "แบบตลับ";
  if (f.includes("cartridge") && f.includes("digital")) parts.push(`มี${box}และดาวน์โหลดตาม Nintendo TH (รอยืนยันชนิดตลับ)`);
  else if (f.includes("cartridge")) parts.push(`มี${box}ตาม Nintendo TH (รอยืนยันชนิดตลับ)`);
  else parts.push("ดาวน์โหลดจาก Nintendo eShop เท่านั้น");
  const url = `/games/${e.slug}`;
  return {
    title: { absolute: `${name} – ตลับหรือดาวน์โหลด? | Keykura` },
    description: parts.join(" · "),
    alternates: { canonical: url },
    openGraph: { url, title: `${name} – ตลับหรือดาวน์โหลด?` },
  };
}

async function Content({ slug }: { slug: string }) {
  const e = getEntry(slug);
  if (!e) notFound();

  if (e.kind === "ps5") return <Ps5Detail game={e.ps5} more={samePublisher(e)} />;

  if (e.kind === "pc") return <PcDetail game={e.pc} more={samePublisher(e)} />;

  const isEdition = e.kind === "edition";
  const name = displayTitle(e);
  const formats = formatsOf(e);
  const date = releaseDate(e);
  const bundle = e.kind === "game" ? e.game.bundle === true : e.edition.bundle;
  const price = e.kind === "edition" ? e.edition.price : null;
  const platform = isEdition ? PLATFORM_EDITION : PLATFORM_GAME;
  const listHref = isEdition ? "/editions" : "/games";
  const listLabel = isEdition ? "Switch 2 Edition" : "เกมทั้งหมด";
  const srcUrl = e.kind === "game" ? e.game.sourceUrl : e.edition.sourceUrl;
  const srcChecked = e.kind === "game" ? e.game.checkedAt : e.edition.checkedAt;
  const more = samePublisher(e).filter((m): m is NintendoEntry => m.kind !== "ps5" && m.kind !== "pc");

  const jsonLd: Record<string, string> = {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: e.title,
    publisher: e.publisher,
    gamePlatform: PLATFORM_GAME,
    datePublished: date,
    url: `${SITE}/games/${e.slug}`,
  };
  // publisher must be an Organization object for schema.org
  const ld = JSON.stringify({ ...jsonLd, publisher: { "@type": "Organization", name: e.publisher } }).replace(/</g, "\\u003c");

  return (
    <section className={`container ${s.page}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      <nav aria-label="breadcrumb" className={s.crumbs}>
        <ol>
          <li><Link href="/">หน้าแรก</Link></li>
          <li><Link href={listHref}>{listLabel}</Link></li>
          <li aria-current="page">{name}</li>
        </ol>
      </nav>

      <span className="eyebrow">{platform}</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em", overflowWrap: "anywhere" }}>{name}</h1>
      <div className={s.meta}>
        <p>ผู้จัดจำหน่าย: {e.publisher}</p>
        <p>
          วางจำหน่ายในไทย: <time dateTime={date}>{formatThaiDate(date)}</time>
        </p>
        <p>แพลตฟอร์ม: {platform}</p>
      </div>

      <div className={s.detail}>
        <div className={s.panel}>
          <h2>ขายแบบไหนในไทย</h2>
          <ul className={s.rows}>
            {formats.includes("cartridge") ? (
              <li className={s.row}>
                <div className={s.badges}><span className="badge badge-warn">{isEdition ? "กล่อง Switch 2 Edition" : "ตลับ"} · รอยืนยันว่าเป็นตลับเต็มหรือ Game-Key Card</span></div>
                <p className={s.note}>Nintendo TH ระบุว่ามี “แบบตลับ” เรายังต้องเช็กจากกล่องจริงว่าเป็นตลับเต็มหรือ Game-Key Card</p>
              </li>
            ) : (
              <li className={s.row}>
                <div className={s.badges}><span className="badge badge-red">{isEdition ? "ไม่มีกล่อง Switch 2 Edition วางขายในไทย" : "ไม่มีตลับวางขายในไทย"} (ตามหน้า Nintendo TH)</span></div>
              </li>
            )}
            {formats.includes("digital") && (
              <li className={s.row}>
                <div className={s.badges}><span className="badge">ดาวน์โหลดจาก Nintendo eShop</span></div>
              </li>
            )}
            {bundle && (
              <li className={s.row}>
                <div className={s.badges}><span className="badge">ชุดรวม (Bundle)</span></div>
              </li>
            )}
          </ul>
        </div>

        {isEdition && (
          <div className={s.panel}>
            <h2>ราคาอัปเกรดเป็น Switch 2 Edition</h2>
            <div className={s.badges}>
              {!price && <span className="badge">ราคาอัปเกรด: ยังไม่ยืนยัน</span>}
              {price?.upgrade.kind === "free" && <span className="badge badge-ok">อัปเกรดฟรี</span>}
              {price?.upgrade.kind === "paid" && <span className="badge badge-red">อัปเกรด {formatUsd(price.upgrade.amount)} USD</span>}
            </div>
            {price?.freeWith && <p className={s.note}>ฟรีสำหรับสมาชิก {price.freeWith}</p>}
            {price?.upgrade.kind === "paid" && <p className={s.note}>ราคาอ้างอิง eShop สหรัฐฯ ราคาใน eShop ไทยอาจต่างกัน</p>}
            <p style={{ marginTop: "12px" }}>
              คุณยังใช้ตลับ Switch 1 เดิมได้ แค่ซื้อหรือดาวน์โหลดแพ็กอัปเกรดเพิ่ม สิทธิ์อัปเกรดผูกกับ Nintendo Account และขายต่อไม่ได้
              แต่ตลับเกมยังขายต่อได้ตามปกติ
            </p>
          </div>
        )}

        <div className={s.panel}>
          <h2>ยังไม่มีข้อมูล</h2>
          <ul className={s.unknown}>
            {["รองรับภาษาไทย", "ราคาในไทย", "แนวเกม"].map((k) => (
              <li key={k}><span>{k}</span><span className="badge">ยังไม่ยืนยัน</span></li>
            ))}
          </ul>
        </div>

        <div className={s.panel}>
          <h2>แหล่งข้อมูล</h2>
          <ul className={s.srcList}>
            <li>
              <a href={srcUrl} target="_blank" rel="noopener">Nintendo Thailand – รายชื่อเกม Switch 2{isEdition ? " Edition" : ""}</a> · ตรวจล่าสุด{" "}
              <time dateTime={srcChecked}>{formatThaiDate(srcChecked)}</time>
            </li>
            {price && (
              <li>
                <a href={price.sourceUrl || PRICE_SOURCE_URL} target="_blank" rel="noopener">Nintendo Everything – {price.sourceTitle}</a> · ตรวจล่าสุด{" "}
                <time dateTime={price.checkedAt}>{formatThaiDate(price.checkedAt)}</time>
              </li>
            )}
          </ul>
        </div>

        <p><Link className={s.report} href="/about#report">เจอข้อมูลผิด?</Link></p>
      </div>

      {more.length > 0 && (
        <div className={s.more}>
          <h2>เกมจากผู้จัดจำหน่ายเดียวกัน</h2>
          <ul className={s.grid}>
            {more.map((m, i) => {
              const initials = displayTitle(m).replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
              const mf = formatsOf(m);
              return (
                <li key={m.slug} className={s.card}>
                  <div className={s.cover} aria-hidden="true" style={{ ["--h" as string]: (i * 47) % 360 }}><span>{initials}</span></div>
                  <div className={s.body}>
                    <h3><Link href={gameHref(m.slug)}>{displayTitle(m)}</Link></h3>
                    <p>{m.publisher}{m.kind === "edition" ? " · Switch 2 Edition" : ""}</p>
                    <div className={s.badges}>
                      {mf.includes("cartridge") ? <span className="badge badge-warn">ตลับ · รอยืนยัน</span> : <span className="badge badge-red">ไม่มีตลับในไทย</span>}
                      {mf.includes("digital") && <span className="badge">ดาวน์โหลด</span>}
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

export default async function Page({ params }: PageProps<"/[lang]/games/[slug]">) {
  const lang = await langOf(params);
  const { slug } = await params;
  return (
    <>
      <UntranslatedNote lang={lang} />
      <Content slug={slug} />
    </>
  );
}
