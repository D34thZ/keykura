# ย้ายไป Cloudflare Workers + R2 (คู่มือสำหรับบอส)

สถานะ: **โค้ด/คอนฟิกพร้อม build และทดสอบในเครื่องแล้ว แต่ยังไม่ได้ deploy** (Vercel ยังใช้อยู่ – `npm run build` เดิมไม่ถูกแตะ)

## สิ่งที่บอสต้องทำเอง
1. สมัคร/เข้า Cloudflare แล้วจด **Account ID** (Dashboard → Workers & Pages → ด้านขวา)
2. สร้าง **API token** ที่ https://dash.cloudflare.com/profile/api-tokens (Custom token) สิทธิ์ขั้นต่ำ:
   - Account → Workers Scripts → Edit
   - Account → Workers R2 Storage → Edit (ถ้าให้ workflow สร้าง bucket เอง)
   - (ตอนผูกโดเมน) Zone → Workers Routes → Edit
3. ใส่ใน GitHub → Settings → Secrets and variables → Actions:
   `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` — **ห้ามวางในแชตหรือ issue**
4. สร้าง R2 bucket ชื่อ `keykura-cache` (Dashboard → R2 → Create bucket หรือ `npx wrangler r2 bucket create keykura-cache`)
5. เมื่อจดโดเมน keykura.com แล้ว: Workers & Pages → keykura → Settings → Domains & Routes → Add custom domain
6. ปิด Vercel หลังตรวจว่า Cloudflare ใช้ได้จริง (ดู "ข้อควรรู้" ด้านล่างก่อน)

## คำสั่ง
- `npm run cf:build` – build ด้วย OpenNext → `.open-next/`
- `npm run cf:preview` – รันใน workerd ในเครื่อง (http://localhost:8787, ไม่ต้องใช้บัญชี)
- `PW_BASE_URL=http://localhost:8787 npm run test:e2e` – รัน Playwright ชุดเดิมกับ preview
- `npm run cf:deploy` – deploy (ต้องมี secrets)
- `npm run cf:typegen` – สร้าง type ของ bindings

## แคช
Incremental cache เก็บใน R2 (`NEXT_INC_CACHE_R2_BUCKET`) และครอบด้วย regional cache (Cache API, โหมด `long-lived`)
ใน `open-next.config.ts` เพื่อให้หน้า static ไม่ต้องอ่าน R2 ทุก request

## ข้อควรรู้ (ความต่างที่พบ)
- OpenNext เตือนว่า Node middleware (`proxy.ts`) และ Cache Components ยัง **experimental** บน Cloudflare
- `proxy.ts` ทำงานได้: rewrite ไทย → `/th`, 308 จาก `/th`, URL ไทยเหมือนเดิม
- **บั๊กที่ยังไม่แก้:** หน้า 404 ที่เกิดจาก proxy (เช่น `/no-such-page`) ถ้าเบราว์เซอร์ยิง `?_rsc=` prefetch มาก่อน
  การ GET ปกติครั้งถัดไปจะได้ **500** แทน 404 (curl ล้วนๆ ไม่เกิด) ทำให้เทส i18n "404" 8 เคสไม่ผ่านบน preview
  ตัด regional cache ออกแล้วก็ยังเกิด → ต้องตามต่อที่ฝั่ง OpenNext/R2 ก่อนย้ายจริง

## ค่าใช้จ่าย (ดูตัวเลขจริงที่หน้าทางการ ไม่ได้เดาไว้ที่นี่)
- Workers: https://developers.cloudflare.com/workers/platform/pricing/
- R2: https://developers.cloudflare.com/r2/pricing/
- ขนาด Worker จำกัด 3 MiB (gzip) แผน free / 10 MiB แผน paid – ตอนนี้ ~1.57 MiB gzip
