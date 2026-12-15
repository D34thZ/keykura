import type { Metadata, Viewport } from "next";
import "@fontsource-variable/anuphan";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { RevealObserver } from "@/components/RevealObserver";

export const metadata: Metadata = {
  metadataBase: new URL("https://keykura.com"),
  title: {
    default: "Keykura (คีย์คุระ) – คลังข้อมูลเกมภาษาไทย",
    template: "%s | Keykura",
  },
  description:
    "Keykura (คีย์คุระ) คลังข้อมูลเกมภาษาไทยสำหรับ Nintendo Switch, PS5 และ PC เช็กได้ว่าเกมไหนเป็นตลับเต็มหรือ Game-Key Card รองรับภาษาไทยไหม อัปเกรดข้ามเครื่องได้หรือเปล่า และราคาในไทยเท่าไหร่ ทุกข้อมูลมีแหล่งอ้างอิง",
  openGraph: { siteName: "Keykura", locale: "th_TH", type: "website" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th">
      <body>
        <a className="sr-only" href="#main">ข้ามไปเนื้อหาหลัก</a>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        <RevealObserver />
      </body>
    </html>
  );
}
