import Link from "next/link";
import { gameHref } from "@/lib/catalog";
import { type Edition, formatUsd, hasBox } from "@/lib/editions";
import s from "../games/games.module.css";

export function EditionCard({ edition, index }: { edition: Edition; index: number }) {
  const initials = edition.title.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
  const up = edition.price?.upgrade;
  return (
    <li className={s.card}>
      <div className={s.cover} aria-hidden="true" style={{ ["--h" as string]: (index * 47) % 360 }}>
        <span>{initials}</span>
      </div>
      <div className={s.body}>
        <h3><Link href={gameHref(edition.slug)}>{edition.title}</Link></h3>
        <p>{edition.publisher}</p>
        <div className={s.badges}>
          {!up && <span className="badge">ราคาอัปเกรด: ยังไม่ยืนยัน</span>}
          {up?.kind === "free" && <span className="badge badge-ok">อัปเกรดฟรี</span>}
          {up?.kind === "paid" && <span className="badge badge-red">อัปเกรด {formatUsd(up.amount)}</span>}
        </div>
        {edition.price?.freeWith && <p>ฟรีสำหรับสมาชิก {edition.price.freeWith}</p>}
        <div className={s.badges}>
          {hasBox(edition) && <span className="badge badge-warn">กล่อง Switch 2 Edition · รอยืนยัน</span>}
          {edition.formats.includes("digital") && <span className="badge">ดาวน์โหลด</span>}
        </div>
      </div>
    </li>
  );
}
