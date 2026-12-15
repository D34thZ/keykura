import type { Metadata } from "next";
import { SOURCES } from "@/data/home";
import { SOCIAL } from "@/data/site";
import { formatThaiDate } from "@/lib/games";
import s from "./about.module.css";

export const metadata: Metadata = {
  title: "เกี่ยวกับ Keykura",
  description: "Keykura คือคลังข้อมูลเกมภาษาไทย ทุกข้อมูลมีแหล่งอ้างอิง ดูวิธีตรวจข้อมูลและแจ้งข้อมูลที่ผิดได้ที่นี่",
  alternates: { canonical: "/about" },
};

const LEVELS = [
  { cls: "badge-ok", label: "ยืนยันแล้ว", desc: "เช็กจากกล่องจริงหรือแหล่งทางการที่ระบุชนิดชัดเจน" },
  { cls: "badge-warn", label: "รอยืนยัน", desc: "มีแหล่งข้อมูลแต่ยังไม่ระบุชนิด เช่น Nintendo TH เขียนว่า “แบบตลับ”" },
  { cls: "", label: "ยังไม่ยืนยัน", desc: "ยังไม่มีแหล่งข้อมูล เราไม่เดา" },
];

// SOCIAL.facebook is still the bare facebook.com placeholder until the page username is set
const hasFacebookPage = !/^https:\/\/www\.facebook\.com\/?$/.test(SOCIAL.facebook);

export default function Page() {
  return (
    <div className={`container ${s.page}`}>
      <section className={`${s.sec} ${s.intro}`} aria-labelledby="what">
        <div>
          <span className="eyebrow">เกี่ยวกับเรา</span>
          <h1 id="what" style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>Keykura คืออะไร</h1>
          <p>
            คลังข้อมูลเกมภาษาไทยของแฟนเกม บอกว่าเกมไหนเป็นตลับเต็ม, Game-Key Card, โค้ดในกล่อง หรือดาวน์โหลดอย่างเดียว
            รองรับภาษาไทยไหม อัปเกรดข้ามเครื่องได้หรือเปล่า และราคาในไทยเท่าไร
          </p>
        </div>
        <img className={s.kagi} src="/brand/kagi.webp" alt="คางิ มาสคอตของ Keykura" width={412} height={1024} decoding="async" />
      </section>

      <section className={s.sec} aria-labelledby="verify">
        <h2 id="verify">เราตรวจข้อมูลยังไง</h2>
        <p>ทุกค่าที่แสดงมีลิงก์แหล่งข้อมูลและวันที่ตรวจล่าสุดในหน้าเกม แต่ละค่ามีสถานะ 3 ระดับ:</p>
        <ul className={s.levels}>
          {LEVELS.map((l) => (
            <li key={l.label}>
              <span className={`badge ${l.cls}`}>{l.label}</span>
              <p>{l.desc}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className={s.sec} aria-labelledby="sources">
        <h2 id="sources">แหล่งข้อมูลที่ใช้ตอนนี้</h2>
        <ul className={s.sources}>
          {Object.values(SOURCES).map((src) => (
            <li key={src.url}>
              <a href={src.url} target="_blank" rel="noopener">{src.label}</a>
              <span>ตรวจล่าสุด <time dateTime={src.checked}>{formatThaiDate(src.checked)}</time></span>
            </li>
          ))}
        </ul>
      </section>

      <section className={s.sec} id="report" aria-labelledby="report-h">
        <h2 id="report-h">เจอข้อมูลผิด?</h2>
        <p>บอกเราได้ว่าข้อมูลไหนผิดและที่ถูกคืออะไร พร้อมแหล่งอ้างอิงหรือรูปกล่อง</p>
        <form className={s.form} autoComplete="off">
          <div className={s.field}>
            <label htmlFor="r-game">ชื่อเกมหรือลิงก์หน้าเกม</label>
            <input id="r-game" name="game" type="text" />
          </div>
          <div className={s.field}>
            <label htmlFor="r-wrong">ข้อมูลที่ผิด</label>
            <textarea id="r-wrong" name="wrong" />
          </div>
          <div className={s.field}>
            <label htmlFor="r-right">ข้อมูลที่ถูก + แหล่งอ้างอิง/รูปกล่อง</label>
            <textarea id="r-right" name="right" />
          </div>
          <div className={s.submit}>
            <button type="submit" className="btn btn-primary" disabled aria-describedby="r-note">ส่งข้อมูล</button>
            <p id="r-note" className={s.note}>ระบบรับแจ้งจะเปิดเร็วๆ นี้</p>
          </div>
        </form>
        {hasFacebookPage ? (
          <p>
            ระหว่างนี้แจ้งเราได้ที่{" "}
            <a className={s.fb} href={SOCIAL.facebook} target="_blank" rel="noopener">เพจ Facebook ของ Keykura</a>
          </p>
        ) : (
          <p>ระหว่างนี้ค้นหาเพจ “Keykura - คลังข้อมูลเกมภาษาไทย” บน Facebook แล้วส่งข้อความหาเราได้</p>
        )}
      </section>

      <section className={s.sec} aria-labelledby="disclaimer">
        <h2 id="disclaimer">ข้อจำกัดความรับผิดชอบ</h2>
        <p>
          Keykura ไม่ได้เกี่ยวข้องกับ Nintendo, Sony หรือ Valve ชื่อเกมเป็นของเจ้าของลิขสิทธิ์ของแต่ละเกม
          เราไม่ใช้โลโก้หรือบ็อกซ์อาร์ตของผู้ผลิต
        </p>
      </section>
    </div>
  );
}
