import { expect, test } from "@playwright/test";

test.describe("/about", () => {
  test("headings, 3 badges, report form", async ({ page }) => {
    await page.goto("/about");
    await expect(page).toHaveTitle(/เกี่ยวกับ Keykura/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Keykura คืออะไร");
    for (const h of ["เราตรวจข้อมูลยังไง", "แหล่งข้อมูลที่ใช้ตอนนี้", "เจอข้อมูลผิด?", "ข้อจำกัดความรับผิดชอบ"]) {
      await expect(page.getByRole("heading", { level: 2, name: h })).toBeVisible();
    }
    for (const b of ["ยืนยันแล้ว", "รอยืนยัน", "ยังไม่ยืนยัน"]) {
      await expect(page.locator(".badge", { hasText: new RegExp(`^${b}$`) })).toBeVisible();
    }
    await expect(page.getByLabel("ชื่อเกมหรือลิงก์หน้าเกม")).toBeVisible();
    await expect(page.getByLabel("ข้อมูลที่ผิด")).toBeVisible();
    await expect(page.getByLabel(/ข้อมูลที่ถูก/)).toBeVisible();
    await expect(page.getByRole("button", { name: "ส่งข้อมูล" })).toBeDisabled();
    await expect(page.getByText("ระบบรับแจ้งจะเปิดเร็วๆ นี้")).toBeVisible();
    await expect(page.getByRole("img", { name: /คางิ/ })).toBeVisible();
  });

  test("link from game page goes to /about#report", async ({ page }) => {
    await page.goto("/games/mario-kart-world");
    await page.getByRole("link", { name: "เจอข้อมูลผิด?" }).click();
    await expect(page).toHaveURL(/\/about#report$/);
    await expect(page.locator("#report")).toBeVisible();
  });

  test("no horizontal scroll", async ({ page }) => {
    await page.goto("/about");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
