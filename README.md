# Keykura (คีย์คุระ)

คลังข้อมูลเกมภาษาไทย: Switch / PS5 / PC · Next.js + Supabase + Vercel

## เริ่มบนคอมเครื่องไหนก็ได้

```bash
git clone <repo-url> keykura && cd keykura
npm ci
cp .env.example .env.local   # ใส่ค่า Supabase (ตอนนี้ยังไม่บังคับ)
npm run dev                  # http://localhost:3000
```

ต้องใช้ Node.js 22 ขึ้นไป

## คำสั่ง

| คำสั่ง | ทำอะไร |
| --- | --- |
| `npm run dev` | เปิดเว็บในเครื่อง |
| `npm run check` | ตรวจทั้งหมด: lint, type, build, ทดสอบ 5 ขนาดจอ |
| `npm run build:static` | ทำเว็บแบบ static ไว้พรีวิวในโฟลเดอร์ `out/` |

## ทีม AI

กฎทั้งหมดอยู่ใน `AGENTS.md` (Claude Code และ Codex อ่านไฟล์นี้) งานที่ต้องทำอยู่ใน `docs/ROADMAP.md`

- สั่งงาน: เปิด Issue จากเทมเพลต "Task for an AI builder" แล้วแท็ก `@claude`
- ตรวจงาน: PR ทุกอันจะแท็ก `@codex review` ให้อัตโนมัติจากเทมเพลต
- CI ทดสอบทุก PR บนมือถือ แท็บเล็ต แล็ปท็อป เดสก์ท็อป และทีวี 4K
- บอสเป็นคนกด Merge เท่านั้น

## โครงสร้าง

- `src/app` หน้าเว็บ · `src/components` ชิ้นส่วน · `src/data` ข้อมูลชั่วคราวก่อนต่อ Supabase
- `supabase/migrations` โครงสร้างฐานข้อมูล · `supabase/seed.sql` ข้อมูลตั้งต้น
- `tests` Playwright
