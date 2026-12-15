import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "คู่มือ" };

export default function Page() {
  return <ComingSoon eyebrow="คู่มือ" title="วิธีดูกล่องเกม" desc="แยกตลับเต็ม Game-Key Card และโค้ดในกล่องจากหน้ากล่อง พร้อมภาพตัวอย่าง กำลังจัดทำ" />;
}
