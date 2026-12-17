import { expect, test } from "@playwright/test";
import eshop from "../src/data/eshop-th/games.json";

type Rec = { slug: string; price: { kind: string; amount?: number; discountPercent?: number | null } | null };
const recs = eshop as unknown as Rec[];
const baht = (n: number) => `฿${n.toLocaleString("en-US")}`;

async function count(page: import("@playwright/test").Page) {
  const text = await page.getByRole("status").textContent();
  return Number(/\d+/.exec(text ?? "")?.[0]);
}

test.describe("Switch 2 game prices (eShop TH)", () => {
  test("sale=1 lists exactly the discounted games, all with -xx%", async ({ page }) => {
    const expected = recs.filter((r) => (r.price?.discountPercent ?? 0) > 0).length;
    expect(expected).toBeGreaterThan(0);
    await page.goto("/switch2?sale=1");
    await expect(page.getByRole("status")).toHaveText(`พบ ${expected} เกม`);
    expect(await count(page)).toBe(expected);
    const cards = page.locator("ul li", { has: page.locator("h2") });
    await expect(cards).toHaveCount(expected);
    const texts = await cards.allTextContents();
    for (const t of texts) expect(t).toMatch(/-\d+%/);
  });

  test("sort=price puts free games first", async ({ page }) => {
    await page.goto("/switch2?sort=price");
    const first = page.locator("ul li", { has: page.locator("h2") }).first();
    await expect(first).toContainText("เล่นฟรี");
  });

  test("Mario Kart World page shows the baht price from the data and the as-of date", async ({ page }) => {
    const r = recs.find((x) => x.slug === "mario-kart-world");
    expect(r?.price?.kind).toBe("paid");
    await page.goto("/games/mario-kart-world");
    await expect(page.getByText(baht(r!.price!.amount!)).first()).toBeVisible();
    await expect(page.getByText(/ราคา Nintendo eShop ไทย ณ/)).toBeVisible();
    await expect(page.getByText("ราคาเวอร์ชันดาวน์โหลดใน eShop – ราคาตลับในร้านอาจต่างกัน")).toBeVisible();
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
    expect(ld.offers.priceCurrency).toBe("THB");
    expect(ld.offers.price).toBe(r!.price!.amount);
  });

  test("English Mario Kart World page says 'Thai Nintendo eShop price'", async ({ page }) => {
    await page.goto("/en/games/mario-kart-world");
    await expect(page.getByText(/Thai Nintendo eShop price/).first()).toBeVisible();
  });

  test("a game without a price says 'ยังไม่ยืนยัน' and has no offers", async ({ page }) => {
    await page.goto("/games/touhou-koumakyou-new-classic-soundtrack-player");
    await expect(page.getByText("ยังไม่ยืนยัน").first()).toBeVisible();
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
    expect(ld.offers).toBeUndefined();
  });
});
