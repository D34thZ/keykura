import type { Metadata } from "next";
import { UntranslatedNote } from "@/components/UntranslatedNote";
import { langOf } from "@/i18n";
import { Suspense } from "react";
import { formatThaiDate } from "@/lib/games";
import { PS5_GAMES, PS5_LIST_URL, filterPs5 } from "@/lib/ps5";
import { Ps5Browser } from "./Ps5Browser";
import { Ps5Card } from "./Ps5Card";
import s from "../games/games.module.css";

export const metadata: Metadata = {
  title: "เกม PS5 ในไทย",
  description: "ค้นหาเกม PS5 จาก PlayStation Thailand ดูว่าเกมไหนมีภาษาไทย พร้อมผู้จัดจำหน่ายและวันวางจำหน่าย",
  alternates: { canonical: "/playstation" },
};

function StaticList() {
  const all = filterPs5(PS5_GAMES, "", "all", "latest");
  return (
    <>
      <p className={s.count}>พบ {all.length} เกม</p>
      <ul className={s.grid}>
        {all.map((g, i) => <Ps5Card key={g.slug} game={g} index={i} />)}
      </ul>
    </>
  );
}

function Content() {
  const checkedAt = PS5_GAMES.map((g) => g.checkedAt).sort().at(-1) ?? "";
  return (
    <section className={`container ${s.page}`} data-platform="playstation">
      <span className="eyebrow">PlayStation 5</span>
      <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>เกม PS5 ในไทย</h1>
      <p className={s.lead}>
        รวม {PS5_GAMES.length} เกมบน PlayStation Thailand ค้นหาและกรองดูว่าเกมไหนมีภาษาไทย (ข้อความหรือเสียง)
      </p>
      <p className={s.source}>
        ข้อมูลจาก <a href={PS5_LIST_URL} target="_blank" rel="noopener">PlayStation Thailand</a> · ตรวจล่าสุด{" "}
        <time dateTime={checkedAt}>{formatThaiDate(checkedAt)}</time>
      </p>
      <Suspense fallback={<StaticList />}>
        <Ps5Browser />
      </Suspense>
    </section>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/playstation">) {
  const lang = await langOf(params);
  return (
    <>
      <UntranslatedNote lang={lang} />
      <Content />
    </>
  );
}
