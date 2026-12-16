import { expect, test } from "@playwright/test";
import games from "../src/data/nintendo-th/switch2-games.json";
import editions from "../src/data/nintendo-th/switch2-editions.json";

test("slugs are unique across games and editions (475 pages)", () => {
  const slugs = [...games, ...editions].map((g) => g.slug);
  expect(slugs.length).toBe(475);
  expect(new Set(slugs).size).toBe(slugs.length);
});

test.describe("/games/[slug]", () => {
  test("Mario Kart World shows cartridge-unverified and download rows", async ({ page }) => {
    await page.goto("/games/mario-kart-world");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Mario Kart World");
    await expect(page.getByText("ตลับ · รอยืนยัน").first()).toBeVisible();
    await expect(page.getByText("ดาวน์โหลดจาก Nintendo eShop")).toBeVisible();
    await expect(page.getByRole("link", { name: "เจอข้อมูลผิด?" })).toHaveAttribute("href", "/about#report");
    await expect(page).toHaveTitle(/ตลับหรือดาวน์โหลด\? \| Keykura$/);
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
    expect(ld["@type"]).toBe("VideoGame");
  });

  test("Red Dead Redemption Switch 2 Edition shows free upgrade", async ({ page }) => {
    const e = editions.find((x) => /red dead redemption/i.test(x.title));
    expect(e).toBeTruthy();
    await page.goto(`/games/${e!.slug}`);
    await expect(page.getByText("อัปเกรดฟรี")).toBeVisible();
    await expect(page.getByText("ฟรี", { exact: false }).first()).toBeVisible();
  });

  test("Tamagotchi Plaza upgrade shows the Thai eShop price in baht", async ({ page }) => {
    await page.goto("/games/tamagotchi-plaza-nintendo-switch-2-edition");
    await expect(page.getByText("฿239").first()).toBeVisible();
    await expect(page.getByText(/ราคา Nintendo eShop ไทย ณ/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Nintendo eShop ไทย (ราคาจาก Nintendo)" })).toBeVisible();
  });

  test("Rune Factory Edition shows the sale badge, regular price and end date", async ({ page }) => {
    await page.goto("/games/rune-factory-guardians-of-azuma-nintendo-switch-2-edition");
    await expect(page.getByText("-50%").first()).toBeVisible();
    await expect(page.locator("s", { hasText: "฿200" })).toBeVisible();
    await expect(page.getByText(/ถึง 5 ม\.ค\. 2027/).first()).toBeVisible();
  });

  test("an edition without a Thai price says not confirmed (TH + EN)", async ({ page }) => {
    await page.goto("/games/planet-of-lana-ii-nintendo-switch-2-edition");
    await expect(page.getByText("ยังไม่ยืนยัน").first()).toBeVisible();
    await page.goto("/en/games/planet-of-lana-ii-nintendo-switch-2-edition");
    await expect(page.getByText("Not confirmed").first()).toBeVisible();
  });

  test("clicking a card on /games opens its page", async ({ page }) => {
    await page.goto("/games");
    await page.getByRole("searchbox", { name: "ค้นหาเกม" }).fill("mario kart");
    await page.getByRole("link", { name: /Mario Kart World/ }).first().click();
    await expect(page).toHaveURL(/\/games\/mario-kart-world/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Mario Kart World");
  });

  test("unknown slug returns 404", async ({ request }) => {
    for (const path of ["/games/this-game-does-not-exist", "/en/games/this-game-does-not-exist"]) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(404);
      expect(await res.text()).toMatch(/<h1[^>]*>/); // full HTML, not an error shell (see not-found.spec.ts)
    }
  });

  test("no horizontal scroll", async ({ page }) => {
    await page.goto("/games/mario-kart-world");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  });
});
