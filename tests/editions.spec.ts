import { expect, test } from "@playwright/test";

test.describe("/editions", () => {
  test("lists all 106 editions in the static HTML", async ({ request }) => {
    const html = await (await request.get("/editions")).text();
    expect(html).toContain("Super Mario Bros. Wonder");
    expect(html.match(/<h3>/g)?.length).toBe(106);
    expect(html).toContain("Nintendo Everything");
  });

  test("search 'wonder' finds Super Mario Bros. Wonder with $19.99", async ({ page }) => {
    await page.goto("/editions");
    await page.getByRole("searchbox", { name: "ค้นหาเกม" }).fill("wonder");
    const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3, name: /Super Mario Bros\. Wonder/ }) });
    await expect(card).toBeVisible();
    await expect(card).toContainText("$19.99");
    await expect(page).toHaveURL(/q=wonder/);
  });

  test("free filter only shows free cards", async ({ page }) => {
    await page.goto("/editions");
    await page.getByRole("button", { name: "อัปเกรดฟรี" }).click();
    await expect(page).toHaveURL(/price=free/);
    const cards = page.getByRole("list").last().getByRole("listitem");
    const n = await cards.count();
    expect(n).toBeGreaterThan(0);
    await expect(page.getByRole("status")).toHaveText(`พบ ${n} เกม`);
    for (const card of await cards.all()) {
      await expect(card).toContainText("อัปเกรดฟรี");
      await expect(card).not.toContainText("$");
    }
  });

  test("linked from the header", async ({ page }) => {
    await page.goto("/");
    const burger = page.getByRole("button", { name: /เปิดเมนู/ });
    if (await burger.isVisible()) {
      await burger.click();
      await page.getByRole("navigation", { name: "เมนูมือถือ" }).getByRole("link", { name: "Switch 2 Edition" }).click();
    } else {
      await page.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: "Switch 2 Edition" }).click();
    }
    await expect(page).toHaveURL(/\/editions$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("no horizontal scroll", async ({ page }) => {
    await page.goto("/editions");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  });
});
