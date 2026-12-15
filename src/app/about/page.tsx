import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "เกี่ยวกับเรา" };

export default function Page() {
  return <ComingSoon eyebrow="เกี่ยวกับเรา" title="Keykura คืออะไร" desc="คลังข้อมูลเกมภาษาไทยของแฟนเกม ทุกข้อมูลมีแหล่งอ้างอิง" />;
}
