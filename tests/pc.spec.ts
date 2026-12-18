import { expect, test } from "@playwright/test";
import pcGames from "../src/data/steam-th/pc-games.json";
// the weekly catalogue adds games – count from the data, never hardcode
const PC_COUNT = pcGames.length;

async function count(page: import("@playwright/test").Page) {
  const text = await page.getByRole("status").textContent();
  return Number(/\d+/.exec(text ?? "")?.[0]);
}

test.describe("/pc", () => {
  test("list loads with heading, criteria, source and price date", async ({ page }) => {
    await page.goto("/pc");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("เกม PC ยอดนิยมบน Steam");
    await expect(page.getByRole("status")).toHaveText(`พบ ${PC_COUNT} เกม`);
    await expect(page.getByText("รีวิวอย่างน้อย 50,000 รีวิว และรีวิวบวกอย่างน้อย 80%")).toBeVisible();
    await expect(page.getByText(/ราคา Steam ไทย ณ/).first()).toBeVisible();
  });

  test("thai=interface shows at least one game", async ({ page }) => {
    await page.goto("/pc?thai=interface");
    const n = await count(page);
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThan(70);
  });

  test("sale=1 cards all show a discount", async ({ page }) => {
    await page.goto("/pc?sale=1");
    expect(await count(page)).toBeGreaterThanOrEqual(1);
    const cards = page.locator("ul li", { has: page.locator("h2") });
    const n = await cards.count();
    for (let i = 0; i < n; i++) await expect(cards.nth(i)).toContainText("-");
  });

  test("Red Dead Redemption 2 page shows baht price and date", async ({ page }) => {
    await page.goto("/games/red-dead-redemption-2");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Red Dead Redemption 2");
    await expect(page.getByText("฿").first()).toBeVisible();
    await expect(page.getByText(/ราคา Steam ไทย ณ/)).toBeVisible();
    await expect(page.getByText("แผ่น PC ในไทย")).toBeVisible();
    await expect(page.getByText(/เริ่มบันทึก(ราคา)?เมื่อ/).first()).toBeVisible();
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
    expect(ld.gamePlatform).toBe("PC");
  });

  test("accent is black on the primary button", async ({ page }) => {
    await page.goto("/pc?q=zzzzzz-no-match");
    await expect(page.getByRole("button", { name: "ล้างตัวกรอง" })).toHaveCSS("background-color", "rgb(17, 17, 17)");
  });

  test("no horizontal scroll on list and detail", async ({ page }) => {
    for (const url of ["/pc", "/games/red-dead-redemption-2"]) {
      await page.goto(url);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
});
