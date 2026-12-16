import type { Metadata } from "next";
import { UntranslatedNote } from "@/components/UntranslatedNote";
import { langOf } from "@/i18n";
import { Suspense } from "react";
import { formatThaiDate } from "@/lib/games";
import { PC_CHECKED_AT, PC_PRICE_CHECKED_AT, PC_GAMES, STEAM_URL, filterPc } from "@/lib/pc";
import { PcBrowser } from "./PcBrowser";
import { PcCard } from "./PcCard";
import s from "../games/games.module.css";

export const metadata: Metadata = {
  title: "เกม PC ยอดนิยมบน Steam",
  description: "เกม PC ขายดีบน Steam ไทยหรือรองรับภาษาไทย ดูภาษาไทย ราคา Steam ไทย และรีวิว พร้อมแหล่งข้อมูล",
  alternates: { canonical: "/pc" },
};

function StaticList() {
  const all = filterPc(PC_GAMES, "", "all", false, "popular");
  return (
    <>
      <p className={s.count}>พบ {all.length} เกม</p>
      <ul className={s.grid}>
        {all.map((g, i) => <PcCard key={g.slug} game={g} index={i} />)}
      </ul>
    </>
  );
}

function Content() {
  const date = <time dateTime={PC_CHECKED_AT}>{formatThaiDate(PC_CHECKED_AT)}</time>;
  const priceDay = <time dateTime={PC_PRICE_CHECKED_AT}>{formatThaiDate(PC_PRICE_CHECKED_AT)}</time>;
  return (
    <section className={`container ${s.page}`} data-platform="pc">
      <span className="eyebrow">PC · Steam</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>เกม PC ยอดนิยมบน Steam</h1>
      <p className={s.lead}>
        คัดจากเกมที่ขายดีบน Steam ไทยหรือรองรับภาษาไทย มีรีวิวอย่างน้อย 50,000 รีวิว และรีวิวบวกอย่างน้อย 80% รวม {PC_GAMES.length} เกม
      </p>
      <p className={s.source}>
        ข้อมูลจาก <a href={STEAM_URL} target="_blank" rel="noopener">Steam</a> · ตรวจล่าสุด {date}
      </p>
      <p className={s.source}>ราคา Steam ไทย ณ {priceDay} · ราคาเปลี่ยนได้ ตรวจราคาล่าสุดที่หน้า Steam ก่อนซื้อ</p>
      <Suspense fallback={<StaticList />}>
        <PcBrowser />
      </Suspense>
    </section>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/pc">) {
  const lang = await langOf(params);
  return (
    <>
      <UntranslatedNote lang={lang} />
      <Content />
    </>
  );
}
