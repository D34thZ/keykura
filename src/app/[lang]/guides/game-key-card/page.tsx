import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";
import { UntranslatedNote } from "@/components/UntranslatedNote";
import { langOf } from "@/i18n";

export const metadata: Metadata = { title: "คู่มือ" };

export default async function Page({ params }: PageProps<"/[lang]/guides/game-key-card">) {
  const lang = await langOf(params);
  return (
    <>
      <UntranslatedNote lang={lang} />
      <ComingSoon lang={lang} eyebrow="คู่มือ" title="วิธีดูกล่องเกม" desc="แยกตลับเต็ม Game-Key Card และโค้ดในกล่องจากหน้ากล่อง พร้อมภาพตัวอย่าง กำลังจัดทำ" />
    </>
  );
}
