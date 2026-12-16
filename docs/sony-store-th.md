# ราคาแผ่นเกม PS5 จาก Sony Store ไทย

ใช้ดึงราคา (บาท) ของเกม PS5 แบบแผ่นจาก https://store.sony.co.th ตามกฎข้อ 1 ใน `AGENTS.md` ทุกค่าต้องมีที่มา

## บอสเพิ่มเกมเอง
1. เปิดไฟล์ [`src/data/sony-store-th/urls.txt`](../src/data/sony-store-th/urls.txt) บน GitHub แล้วกดรูปดินสอ (Edit)
2. เพิ่ม 1 บรรทัด = 1 ลิงก์สินค้า เช่น `https://store.sony.co.th/products/ps5-god-of-war-ragnarok-standard`
   (บรรทัดว่าง หรือขึ้นต้นด้วย `#` จะถูกข้าม)
3. กด **Commit changes**
4. บอก Friday หรือไปที่ Actions → workflow **Import data** → เลือก `import:sony-store-th` → Run workflow

ผลลัพธ์อยู่ที่ `src/data/sony-store-th/discs.json` (workflow จะ push ไปที่ branch `data/...` ให้ Friday เปิด PR)

## ข้อมูลที่เก็บ
- `productName`, `modelCode` (เช่น `ECAS-00026E`), `price` (บาท, ระบุว่าเป็นราคาขายปลีกแนะนำถ้าหน้าบอก), `soldOut`
- `matchedSlug` = เกมใน `ps5-games.json` ที่ชื่อ (หลังตัด `PlayStation®5`/`PS5` และ ™®) ตรงเป๊ะ; ไม่ชัด = `null`
  (ชื่อภาษาไทยในรายการเกมจะไม่ตรงกับชื่ออังกฤษของ Sony จึงเป็น `null` จนกว่า Friday จับคู่เอง)
- `format` เป็น `"disc-unverified"` เสมอ – หน้าร้านไม่ยืนยันว่าเป็นแผ่น Friday/บอสตรวจทีหลัง

## รันเอง
`npm run import:sony-store-th`
