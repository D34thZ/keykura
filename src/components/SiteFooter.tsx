import Link from "next/link";
import { NAV, SOCIAL } from "@/data/site";
import styles from "./SiteFooter.module.css";

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.grid}`}>
        <div className={styles.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/keykura-mark.svg" alt="" width={40} height={40} />
          <div>
            <strong>Keykura (คีย์คุระ)</strong>
            <p>คลังข้อมูลเกมภาษาไทย รู้ก่อนซื้อทุกเกม</p>
          </div>
        </div>
        <nav aria-label="ลิงก์ท้ายเว็บ" className={styles.links}>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href}>{n.label}</Link>
          ))}
          <a href={SOCIAL.facebook} target="_blank" rel="noopener">Facebook</a>
        </nav>
      </div>
      <div className={`container ${styles.legal}`}>
        <p>
          Keykura เป็นเว็บไซต์ของแฟนเกม ไม่ได้เกี่ยวข้องกับ Nintendo, Sony หรือผู้พัฒนาเกมใดๆ
          ชื่อเกมและเครื่องหมายการค้าทั้งหมดเป็นของเจ้าของแต่ละราย ข้อมูลทุกชิ้นระบุแหล่งอ้างอิงและวันที่ตรวจสอบ
        </p>
        <p>© Keykura</p>
      </div>
    </footer>
  );
}
