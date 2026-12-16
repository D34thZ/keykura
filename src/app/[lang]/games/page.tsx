import type { Metadata } from "next";
import { UntranslatedNote } from "@/components/UntranslatedNote";
import { langOf } from "@/i18n";
import { Suspense } from "react";
import { GAMES, filterGames, formatThaiDate } from "@/lib/games";
import { GameCard } from "./GameCard";
import { GamesBrowser } from "./GamesBrowser";
import s from "./games.module.css";

export const metadata: Metadata = {
  title: "เกม Nintendo Switch 2 ทั้งหมดในไทย",
  description: "ค้นหาและกรองเกม Switch 2 ที่วางจำหน่ายในไทย ดูว่ามีแบบตลับหรือดาวน์โหลดอย่างเดียว พร้อมวันวางจำหน่าย",
};

// Shown in the static HTML (and until the client hydrates): the full, unfiltered list.
function StaticList() {
  const all = filterGames(GAMES, "", "all", "latest");
  return (
    <>
      <p className={s.count}>พบ {all.length} เกม</p>
      <ul className={s.grid}>
        {all.map((g, i) => <GameCard key={g.slug} game={g} index={i} />)}
      </ul>
    </>
  );
}

function Content() {
  const { sourceUrl, checkedAt } = GAMES[0];
  return (
    <section className={`container ${s.page}`}>
      <span className="eyebrow">Nintendo Switch 2</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>เกมทั้งหมดในไทย</h1>
      <p className={s.lead}>ค้นหาและกรองเกม Switch 2 ว่าเกมไหนมีแบบตลับ เกมไหนต้องดาวน์โหลด</p>
      <p className={s.source}>
        ข้อมูลจาก <a href={sourceUrl} target="_blank" rel="noopener">Nintendo Thailand</a> · ตรวจล่าสุด{" "}
        <time dateTime={checkedAt}>{formatThaiDate(checkedAt)}</time>
      </p>
      <Suspense fallback={<StaticList />}>
        <GamesBrowser />
      </Suspense>
    </section>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/games">) {
  const lang = await langOf(params);
  return (
    <>
      <UntranslatedNote lang={lang} />
      <Content />
    </>
  );
}
