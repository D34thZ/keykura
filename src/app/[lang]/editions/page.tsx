import type { Metadata } from "next";
import { UntranslatedNote } from "@/components/UntranslatedNote";
import { langOf } from "@/i18n";
import { Suspense } from "react";
import { EDITIONS, PRICE_SOURCE_URL, filterEditions } from "@/lib/editions";
import { formatThaiDate } from "@/lib/games";
import prices from "@/data/upgrade-prices.json";
import { EditionCard } from "./EditionCard";
import { EditionsBrowser } from "./EditionsBrowser";
import s from "../games/games.module.css";

export const metadata: Metadata = {
  title: "เกม Switch 2 Edition และราคาอัปเกรด",
  description: "เกม Switch 1 ที่อัปเกรดเป็นเวอร์ชัน Switch 2 ได้ ดูว่าอัปเกรดฟรีหรือเสียเงิน และมีกล่องในไทยหรือไม่",
};

function StaticList() {
  const all = filterEditions(EDITIONS, "", "all");
  return (
    <>
      <p className={s.count}>พบ {all.length} เกม</p>
      <ul className={s.grid}>
        {all.map((e, i) => <EditionCard key={e.slug} edition={e} index={i} />)}
      </ul>
    </>
  );
}

function Content() {
  const thChecked = EDITIONS[0].checkedAt;
  const thUrl = EDITIONS[0].sourceUrl;
  const priceChecked = prices[0]?.checkedAt ?? thChecked;
  return (
    <section className={`container ${s.page}`}>
      <span className="eyebrow">Switch 2 Edition</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>เกม Switch 2 Edition</h1>
      <p className={s.lead}>เกม Switch 1 ที่อัปเกรดเป็นเวอร์ชัน Switch 2 ได้</p>
      <p className={s.source}>
        รายชื่อเกมจาก <a href={thUrl} target="_blank" rel="noopener">Nintendo Thailand</a> · ตรวจล่าสุด{" "}
        <time dateTime={thChecked}>{formatThaiDate(thChecked)}</time>
        {" · "}ราคาอัปเกรดจาก <a href={PRICE_SOURCE_URL} target="_blank" rel="noopener">Nintendo Everything</a> · ตรวจล่าสุด{" "}
        <time dateTime={priceChecked}>{formatThaiDate(priceChecked)}</time>
      </p>
      <div className={s.empty} style={{ textAlign: "left", padding: "20px 24px", marginTop: "20px" }}>
        <h2 style={{ fontSize: "1.1rem" }}>อัปเกรดทำงานยังไง</h2>
        <p style={{ margin: "6px 0 0" }}>
          คุณยังใช้ตลับ Switch 1 เดิมได้ แค่ซื้อหรือดาวน์โหลดแพ็กอัปเกรดเพิ่ม สิทธิ์อัปเกรดผูกกับ Nintendo Account และขายต่อไม่ได้
          แต่ตลับเกมยังขายต่อได้ตามปกติ
        </p>
      </div>
      <Suspense fallback={<StaticList />}>
        <EditionsBrowser />
      </Suspense>
      <p className={s.source} style={{ marginTop: "24px" }}>
        ราคาเป็นราคา eShop สหรัฐฯ หน่วยดอลลาร์ (USD) ใช้อ้างอิงเท่านั้น ราคาใน eShop ไทยอาจต่างกัน
        เกมที่ไม่มีราคาแสดงว่า “ยังไม่ยืนยัน”
      </p>
    </section>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/editions">) {
  const lang = await langOf(params);
  return (
    <>
      <UntranslatedNote lang={lang} />
      <Content />
    </>
  );
}
