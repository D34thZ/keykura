import Link from "next/link";
import { GameBackdrop } from "@/components/GameBackdrop";
import { CountUp } from "@/components/CountUp";
import { RailControls } from "@/components/RailControls";
import { PLATFORMS, SOCIAL } from "@/data/site";
import { EDITIONS, FORMATS, SOURCES, SPOTLIGHT, STATS } from "@/data/home";
import { gameHref, slugForTitle } from "@/lib/catalog";
import s from "./home.module.css";

const CHIPS = [
  { label: "มีแบบตลับ", href: "/games?format=cartridge" },
  { label: "ดาวน์โหลดอย่างเดียว", href: "/games?format=digital" },
  { label: "เกมใหม่ล่าสุด", href: "/games?sort=latest" },
  { label: "Switch 2 Edition", href: "/editions" },
];

export default function Home() {
  return (
    <>
      {/* 1. HERO */}
      <section className={s.hero}>
        <GameBackdrop />
        <div className={`container ${s.heroInner}`}>
          <span className={`eyebrow ${s.heroEyebrow}`}>คลังข้อมูลเกมภาษาไทย</span>
          <h1 className={s.heroTitle}>
            รู้ก่อนซื้อ <span className={s.heroRed}>ทุกเกม</span>
          </h1>
          <p className={s.heroSub}>
            ตลับเต็มหรือ Game-Key? มีภาษาไทยไหม? อัปเกรดได้หรือเปล่า? เช็กได้ในที่เดียว ทุกข้อมูลมีแหล่งอ้างอิง
          </p>
          <form action="/games" method="get" className={s.searchBox} role="search">
            <label htmlFor="q" className="sr-only">ค้นหาเกม</label>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input id="q" name="q" type="search" placeholder="พิมพ์ชื่อเกม เช่น Mario Kart World" autoComplete="off" />
            <button className="btn btn-primary" type="submit">เช็กเลย</button>
          </form>
          <div className={s.chips}>
            {CHIPS.map((c) => (
              <Link key={c.label} href={c.href} className={s.chip}>{c.label}</Link>
            ))}
          </div>
          <p className={s.heroHint} aria-hidden="true">ลองแตะไอคอนเกมที่ลอยอยู่ดูสิ 🔑</p>
        </div>
      </section>

      {/* 2. STATS */}
      <section className={s.stats} aria-label="ตัวเลขในฐานข้อมูล">
        <div className={`container ${s.statsGrid}`}>
          {STATS.map((st, i) => (
            <div key={st.label} className={`reveal ${s.stat}`} style={{ ["--i" as string]: i }}>
              <strong><CountUp to={st.value} /></strong>
              <span>{st.label}</span>
            </div>
          ))}
        </div>
        <p className={`container ${s.statsNote}`}>
          ข้อมูลจาก <a href={SOURCES.ntLineup.url} target="_blank" rel="noopener">Nintendo Thailand</a> ตรวจล่าสุด 14 ธ.ค. 2026
        </p>
      </section>

      {/* 3. FORMAT GUIDE */}
      <section className="section">
        <div className="container">
          <div className="section-head reveal">
            <span className="eyebrow">เช็กกล่องก่อนจ่าย</span>
            <h2>เกมแบบไหน ขายต่อได้?</h2>
            <p>กล่องเกมหน้าตาคล้ายกัน แต่ข้างในไม่เหมือนกัน รู้ 4 แบบนี้ไว้ ไม่มีวันซื้อพลาด</p>
          </div>
          <div className={s.formatGrid}>
            {FORMATS.map((f, i) => (
              <article key={f.code} className={`reveal ${s.formatCard}`} style={{ ["--i" as string]: i }}>
                <div className={`${s.formatIcon} ${s["tone_" + f.tone]}`} aria-hidden="true">{i + 1}</div>
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
                <span className={`badge ${f.resell ? "badge-ok" : "badge-red"}`}>
                  {f.resell ? "✓ ขายต่อได้" : "✕ ขายต่อไม่ได้"}
                </span>
              </article>
            ))}
          </div>
          <div className="reveal" style={{ marginTop: 28 }}>
            <Link href="/guides/game-key-card" className="btn btn-ghost">ดูวิธีดูกล่องเกมแบบละเอียด →</Link>
          </div>
        </div>
      </section>

      {/* 4. SPOTLIGHT RAIL */}
      <section className={`section ${s.soft}`}>
        <div className="container">
          <div className="section-head reveal">
            <span className="eyebrow">Nintendo Switch 2</span>
            <h2>เกมเด่นตอนนี้</h2>
            <p>ป้าย &quot;ตลับ&quot; คือ Nintendo ไทยระบุว่ามีแบบตลับ เรากำลังยืนยันทีละเกมว่าเป็นตลับเต็มหรือ Game-Key</p>
          </div>
        </div>
        <RailControls className={s.rail} label="รายการเกมเด่น เลื่อนซ้ายขวาได้">
          {SPOTLIGHT.map((g, i) => (
            <article key={g.title} className={`reveal ${s.gameCard}`} style={{ ["--i" as string]: i % 4 }}>
              <div className={s.cover} aria-hidden="true" style={{ ["--h" as string]: (i * 47) % 360 }}>
                <span>{g.title.split(" ").slice(0, 2).map((w) => w[0]).join("")}</span>
              </div>
              <div className={s.gameBody}>
                <h3>
                  {(() => {
                    const slug = slugForTitle(g.title);
                    return slug ? <Link href={gameHref(slug)}>{g.title}</Link> : g.title;
                  })()}
                </h3>
                <p>{g.publisher} · {g.genre}</p>
                <div className={s.badges}>
                  {g.formats.includes("cartridge") && <span className="badge badge-warn">ตลับ · รอยืนยัน</span>}
                  {g.formats.includes("digital") && <span className="badge">ดาวน์โหลด</span>}
                  {!g.formats.includes("cartridge") && <span className="badge badge-red">ไม่มีตลับในไทย</span>}
                </div>
              </div>
            </article>
          ))}
        </RailControls>
      </section>

      {/* 5. SWITCH 2 EDITION */}
      <section className="section">
        <div className="container">
          <div className="section-head reveal">
            <span className="eyebrow">Switch 2 Edition</span>
            <h2>ตลับ Switch 1 เล่นแบบ Switch 2</h2>
            <p>มี {STATS[2].value} เกมที่อัปเกรดได้ บางเกมฟรี บางเกมต้องซื้อ Upgrade Pack ตลับเดิมยังขายต่อได้ปกติ</p>
          </div>
          <div className={s.editionGrid}>
            <div className={`reveal ${s.editionCard} ${s.editionFree}`}>
              <h3>อัปเกรดฟรี</h3>
              <ul>{EDITIONS.free.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
            <div className={`reveal ${s.editionCard}`} style={{ ["--i" as string]: 1 }}>
              <h3>อัปเกรดแบบเสียเงิน</h3>
              <ul>
                {EDITIONS.paid.map((p) => (
                  <li key={p.title}>
                    <span>{p.title}{p.note && <small> · {p.note}</small>}</span>
                    <b>${p.usd}</b>
                  </li>
                ))}
              </ul>
              <p className={s.fine}>
                ราคาอ้างอิง eShop สหรัฐฯ (USD) จาก <a href={SOURCES.upgradePrices.url} target="_blank" rel="noopener">Nintendo Everything</a>
              </p>
            </div>
          </div>
          <div className="reveal" style={{ marginTop: 28 }}>
            <Link href="/editions" className="btn btn-ghost">ดูครบทั้ง {STATS[2].value} เกม →</Link>
          </div>
        </div>
      </section>

      {/* 6. PLATFORMS */}
      <section className={`section ${s.soft}`}>
        <div className="container">
          <div className="section-head reveal">
            <span className="eyebrow">เลือกเครื่องของคุณ</span>
            <h2>ทุกเครื่อง ในที่เดียว</h2>
          </div>
          <div className={s.platformGrid}>
            {PLATFORMS.map((p, i) => (
              <Link
                key={p.slug}
                href={p.slug === "ps5" ? "/playstation" : p.slug === "pc" ? "/pc" : p.ready ? `/games?platform=${p.slug}` : "#"}
                aria-disabled={!p.ready}
                className={`reveal ${s.platform} ${p.ready ? "" : s.platformSoon}`}
                style={{ ["--i" as string]: i }}
              >
                <strong>{p.short}</strong>
                <span>{p.ready ? p.name : "เร็วๆ นี้"}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 7. TRUST */}
      <section className="section">
        <div className="container">
          <div className="section-head reveal">
            <span className="eyebrow">ไม่เดา</span>
            <h2>ทุกข้อมูลมีที่มา</h2>
            <p>เราไม่เขียนจากความจำ ทุกช่องในฐานข้อมูลผูกกับแหล่งอ้างอิงและวันที่ตรวจสอบ</p>
          </div>
          <ol className={s.steps}>
            {[
              ["เก็บจากแหล่งทางการ", "หน้าเว็บ Nintendo, Sony และผู้จัดจำหน่ายในไทย"],
              ["ยืนยันกับของจริง", "ดูกล่องและตลับจริง ก่อนเปลี่ยนสถานะเป็น \"ยืนยันแล้ว\""],
              ["แสดงที่มาทุกครั้ง", "กดดูแหล่งอ้างอิงได้ในทุกหน้าเกม ถ้าเจอผิดแจ้งเราได้ทันที"],
            ].map(([t, d], i) => (
              <li key={t} className={`reveal ${s.step}`} style={{ ["--i" as string]: i }}>
                <span className={s.stepNo}>{i + 1}</span>
                <h3>{t}</h3>
                <p>{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 8. COMMUNITY / KAGI */}
      <section className={`section ${s.kagiSection}`}>
        <div className={`container ${s.kagi}`}>
          <div className={`reveal ${s.kagiText}`}>
            <span className="eyebrow">คางิ · Kagi</span>
            <h2>อยากให้เช็กเกมไหน บอกคางิได้เลย</h2>
            <p>เกมที่คนขอเยอะที่สุด เราเช็กให้ก่อน ติดตามเพจไว้ ไม่พลาดเกมลดราคาและข่าวตลับใหม่</p>
            <div className={s.kagiCta}>
              <a href={SOCIAL.facebook} className="btn btn-primary" target="_blank" rel="noopener">ติดตามบน Facebook</a>
              <Link href="/about" className="btn btn-ghost">รู้จัก Keykura</Link>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={`reveal ${s.kagiImg}`} src="/brand/kagi.webp" alt="คางิ มาสคอตของ Keykura ชูตราประทับ k" width={412} height={1024} loading="lazy" decoding="async" />
        </div>
      </section>
    </>
  );
}
