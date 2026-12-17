import { expect, test } from "@playwright/test";

test.describe("/switch2", () => {
  test("lists all 369 games in the static HTML", async ({ request }) => {
    const html = await (await request.get("/switch2")).text();
    expect(html).toContain("Mario Kart World");
    expect((html.match(/ตลับ · รอยืนยัน|ไม่มีตลับในไทย/g) ?? []).length).toBeGreaterThanOrEqual(369);
  });

  test("search 'mario kart' finds Mario Kart World and updates the URL", async ({ page }) => {
    await page.goto("/switch2");
    await page.getByRole("searchbox", { name: "ค้นหาเกม" }).fill("mario kart");
    await expect(page.getByRole("heading", { level: 2, name: /Mario Kart World/ })).toBeVisible();
    await expect(page).toHaveURL(/q=mario(\+|%20)kart/);
  });

  test("download-only filter shows 298 games", async ({ page }) => {
    await page.goto("/switch2");
    await page.getByRole("button", { name: "ดาวน์โหลดอย่างเดียว" }).click();
    await expect(page.getByRole("status")).toHaveText("พบ 298 เกม");
    await expect(page).toHaveURL(/format=digital/);
    await page.goBack();
    await expect(page.getByRole("status")).toHaveText("พบ 369 เกม");
  });

  test("cartridge filter shows 71 games and cards say 'ตลับ · รอยืนยัน'", async ({ page }) => {
    await page.goto("/switch2?format=cartridge");
    await expect(page.getByRole("status")).toHaveText("พบ 71 เกม");
    await expect(page.getByText("ตลับ · รอยืนยัน").first()).toBeVisible();
  });

  test("?q= from the home page works", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("search").getByRole("searchbox").fill("mario kart");
    await page.getByRole("button", { name: "เช็กเลย" }).click();
    await expect(page).toHaveURL(/\/games\?q=mario/);
    await expect(page.getByRole("heading", { level: 2, name: /Mario Kart World/ })).toBeVisible();
  });

  test("empty state can be cleared", async ({ page }) => {
    await page.goto("/switch2?q=zzzzzz");
    await expect(page.getByText("ไม่เจอเกม")).toBeVisible();
    await page.getByRole("button", { name: "ล้างตัวกรอง" }).click();
    await expect(page.getByRole("status")).toHaveText("พบ 369 เกม");
  });

  test("no horizontal scroll", async ({ page }) => {
    await page.goto("/switch2");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  });
});
