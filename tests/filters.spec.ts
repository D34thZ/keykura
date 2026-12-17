import { expect, test } from "@playwright/test";
import editions from "../src/data/nintendo-th/switch2-editions.json";

const FILTERED = ["/switch2?sale=1", "/games?sale=1", "/pc?sale=1", "/playstation?psplus=1", "/editions?price=free"];

test.describe("filtered links never flash the unfiltered list", () => {
  for (const url of FILTERED) {
    test(`${url}: before hydration only a loading note is visible`, async ({ browser, baseURL }) => {
      // no JS = what the user sees before the client reads ?filters
      const ctx = await browser.newContext({ javaScriptEnabled: false, baseURL });
      const page = await ctx.newPage();
      await page.goto(url);
      await expect(page.getByTestId("list-loading")).toBeVisible();
      await expect(page.locator("main ul li:visible")).toHaveCount(0);
      await ctx.close();
    });

    test(`${url}: the number of visible cards never exceeds the final filtered count`, async ({ page }) => {
      await page.addInitScript(() => {
        const w = window as unknown as { __max: number };
        w.__max = 0;
        const tick = () => {
          const n = [...document.querySelectorAll("main ul li")].filter((el) => (el as HTMLElement).offsetParent !== null).length;
          if (n > w.__max) w.__max = n;
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.goto(url);
      await expect(page.getByTestId("list-loading")).toHaveCount(0);
      const final = Number(((await page.getByRole("status").first().textContent()) ?? "").match(/\d+/)?.[0]);
      expect(final).toBeGreaterThan(0);
      const max = await page.evaluate(() => (window as unknown as { __max: number }).__max);
      // header/footer lists are not under <main>; cards are the only <li> in main besides filter-less ones
      expect(max).toBeLessThanOrEqual(final);
    });
  }
});

test.describe("/editions filter groups", () => {
  test("'box in Thailand' is its own fieldset and combines with the price filter", async ({ page }) => {
    await page.goto("/editions");
    const priceGroup = page.getByRole("group", { name: "ราคาอัปเกรด" });
    await expect(priceGroup.getByRole("button", { name: "มีกล่องในไทย" })).toHaveCount(0);
    const boxGroup = page.getByRole("group", { name: "กล่องเกม" });
    const box = boxGroup.getByRole("button", { name: "มีกล่องในไทย" });
    await expect(box).toBeVisible();
    await box.click();
    await expect(box).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/box=1/);
    const boxCount = editions.filter((e) => e.formats.includes("cartridge")).length;
    await expect(page.getByRole("status")).toHaveText(`พบ ${boxCount} เกม`);
    await priceGroup.getByRole("button", { name: "อัปเกรดฟรี" }).click();
    await expect(page).toHaveURL(/price=free/);
    await expect(page).toHaveURL(/box=1/);
  });

  test("old ?price=box links still filter by box", async ({ page }) => {
    await page.goto("/editions?price=box");
    const boxCount = editions.filter((e) => e.formats.includes("cartridge")).length;
    await expect(page.getByRole("status")).toHaveText(`พบ ${boxCount} เกม`);
    await expect(page.getByRole("button", { name: "มีกล่องในไทย" })).toHaveAttribute("aria-pressed", "true");
  });
});
