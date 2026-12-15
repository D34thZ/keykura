import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "เกมทั้งหมด" };

export default function Page() {
  return <ComingSoon eyebrow="เกมทั้งหมด" title="เกมทั้งหมด" desc="ค้นหาและกรองเกมตามเครื่อง รูปแบบตลับ และภาษาไทย กำลังเชื่อมฐานข้อมูล" />;
}
