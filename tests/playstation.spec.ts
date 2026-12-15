import { expect, test } from "@playwright/test";

test.describe("/playstation", () => {
  test("list loads with heading, source link and cards", async ({ page }) => {
    await page.goto("/playstation");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("เกม PS5 ในไทย");
    await expect(page.getByRole("status")).toHaveText("พบ 132 เกม");
    await expect(page.getByRole("link", { name: "PlayStation Thailand" })).toHaveAttribute("href", "https://www.playstation.com/th-th/ps5/games/");
  });

  test("thai=any filter shows at least one game", async ({ page }) => {
    await page.goto("/playstation?thai=any");
    const text = await page.getByRole("status").textContent();
    const n = Number(/\d+/.exec(text ?? "")?.[0]);
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThan(132);
  });

  test("God of War Ragnarok shows Thai version and unverified blocks", async ({ page }) => {
    await page.goto("/games/god-of-war-ragnarok");
    await expect(page.getByText("มีฉบับภาษาไทย").first()).toBeVisible();
    await expect(page.getByText("ยังไม่ยืนยัน").first()).toBeVisible();
    await expect(page.getByText("ชื่อสินค้าบน PlayStation Thailand ระบุว่าเป็นฉบับภาษาไทย")).toBeVisible();
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
    expect(ld.gamePlatform).toEqual(["PlayStation 5", "PlayStation 4"]);
  });

  test("Apex Legends PS5 page renders", async ({ page }) => {
    const res = await page.goto("/games/apex-legends-ps5");
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Apex");
  });

  test("no horizontal scroll on list and detail", async ({ page }) => {
    for (const url of ["/playstation", "/games/god-of-war-ragnarok"]) {
      await page.goto(url);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });

  test("accent is PlayStation blue on the primary button, header stays red", async ({ page }) => {
    await page.goto("/playstation?q=zzzzzz-no-match");
    const btn = page.getByRole("button", { name: "ล้างตัวกรอง" });
    await expect(btn).toHaveCSS("background-color", "rgb(0, 112, 209)");
    const accent = await page.locator('[data-platform="playstation"]').evaluate((el) => getComputedStyle(el).getPropertyValue("--accent").trim());
    expect(accent).toBe("#0070d1");
    const headerAccent = await page.locator("header").first().evaluate((el) => getComputedStyle(el).getPropertyValue("--accent").trim());
    expect(headerAccent).not.toBe("#0070d1");
  });
});
