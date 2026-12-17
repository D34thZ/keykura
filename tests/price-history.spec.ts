import { expect, test } from "@playwright/test";
import eshopGames from "../src/data/eshop-th/games.json";
import eshopHistory from "../src/data/eshop-th/price-history.json";
import steamHistory from "../src/data/steam-th/price-history.json";

// The pages are static, so these tests run against the real history files. Today the history is shorter than
// 14 days, so every game page must show the "chart appears after 14 days" note with the right day count.
// (Chart logic itself: tests/unit/price-history.test.ts.)
type H = { checks: string[]; games: Record<string, [string, ...number[]][]> };
const daysRecorded = (h: H, key: string) => {
  const first = h.games[key]?.[0]?.[0];
  return h.checks.filter((c) => c >= first).length;
};

test.describe("price history chart", () => {
  test("PC game with < 14 days shows the note with the real number of days", async ({ page }) => {
    const n = daysRecorded(steamHistory as unknown as H, "400");
    test.skip(n >= 14, "enough history now – the chart is shown instead");
    await page.goto("/games/portal");
    await expect(page.getByRole("heading", { level: 3, name: "ประวัติราคา" })).toBeVisible();
    await expect(page.getByText(`เก็บมาแล้ว ${n} วัน`)).toBeVisible();
    await expect(page.getByText("กราฟจะขึ้นเมื่อครบ 14 วัน")).toBeVisible();
    await expect(page.locator('svg[role="img"]')).toHaveCount(0);
  });

  test("Switch 2 game with < 14 days shows the note (English too)", async ({ page }) => {
    const rec = (eshopGames as { slug: string; nsuid: string }[]).find((g) => g.slug === "mario-kart-world");
    expect(rec).toBeTruthy();
    const n = daysRecorded(eshopHistory as unknown as H, rec!.nsuid);
    test.skip(n >= 14, "enough history now – the chart is shown instead");
    await page.goto("/games/mario-kart-world");
    await expect(page.getByText(`เก็บมาแล้ว ${n} วัน`)).toBeVisible();
    await expect(page.getByText("กราฟจะขึ้นเมื่อครบ 14 วัน")).toBeVisible();
    await page.goto("/en/games/mario-kart-world");
    await expect(page.getByText(/the chart appears after 14 days/)).toBeVisible();
  });

  test("no horizontal scroll on game pages", async ({ page }) => {
    for (const path of ["/games/portal", "/games/mario-kart-world"]) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });

  test("?range= does not break the page", async ({ page }) => {
    const res = await page.goto("/games/portal?range=3m");
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Portal");
  });
});
