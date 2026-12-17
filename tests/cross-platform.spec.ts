import { expect, test } from "@playwright/test";

// Groups that must exist in the real data (checked against src/data when this was written).
const GROUP_SAMPLES: [string, string][] = [
  ["apex-legends", "apex-legends-ps5"],
  ["overwatch", "overwatch-ps5"],
  ["palworld", "palworld-pc"],
];

test.describe("cross-platform comparison", () => {
  for (const [a, b] of GROUP_SAMPLES) {
    test(`${a} page has the comparison block linking to ${b}`, async ({ page, request }) => {
      await page.goto(`/games/${a}`);
      const block = page.getByTestId("cross-platform");
      await expect(block.getByRole("heading", { name: "เล่นได้บนเครื่องไหนบ้าง" })).toBeVisible();
      await expect(block.getByText("ยังไม่ยืนยัน").first()).toBeVisible();
      const href = await block.locator(`a[href="/games/${b}"]`).getAttribute("href");
      expect(href).toBe(`/games/${b}`);
      expect((await request.get(href!)).status()).toBe(200);
      await page.goto(`/games/${b}`);
      await expect(page.getByTestId("cross-platform").locator(`a[href="/games/${a}"]`)).toHaveCount(1);
    });
  }

  test("a game without a group has no comparison block", async ({ page }) => {
    await page.goto("/games/red-dead-redemption-2");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByTestId("cross-platform")).toHaveCount(0);
  });

  test("English game page uses English text and /en links", async ({ page }) => {
    await page.goto("/en/games/apex-legends");
    const block = page.getByTestId("cross-platform");
    await expect(block.getByRole("heading", { name: "Which consoles can you play it on?" })).toBeVisible();
    await expect(block.locator('a[href="/en/games/apex-legends-ps5"]')).toHaveCount(1);
  });

  test("/compare has one row per group and search narrows it", async ({ page }) => {
    await page.goto("/compare");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("เทียบเกมเดียวกันข้ามเครื่อง");
    const rows = page.getByTestId("compare-row");
    const n = await rows.count();
    expect(n).toBeGreaterThanOrEqual(3);
    await expect(page.getByRole("status")).toHaveText(`พบ ${n} เกม`);
    await page.getByRole("searchbox").fill("apex");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("PlayStation 5");
  });

  test("/en/compare is English", async ({ page }) => {
    await page.goto("/en/compare");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Compare the same game across platforms");
    await expect(page.getByTestId("compare-row").first().locator("a").first()).toHaveAttribute("href", /^\/en\/games\//);
  });

  test("sitemap lists /compare and /en/compare", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toMatch(/<loc>[^<]*\/compare<\/loc>/);
    expect(xml).toMatch(/<loc>[^<]*\/en\/compare<\/loc>/);
  });

  test("list cards show the 'also on' badge", async ({ page }) => {
    await page.goto("/switch2?q=apex");
    await expect(page.getByText("มีบน PS5").first()).toBeVisible();
    await page.goto("/playstation?q=palworld");
    await expect(page.getByText("มีบน PC").first()).toBeVisible();
  });
});
