import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "Switch 2 Edition" };

export default function Page() {
  return <ComingSoon eyebrow="Switch 2 Edition" title="Switch 2 Edition" desc="รายชื่อ 106 เกมพร้อมราคาอัปเกรด กำลังนำเข้าข้อมูล" />;
}
