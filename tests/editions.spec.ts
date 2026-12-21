import { expect, test } from "@playwright/test";
import packs from "../src/data/eshop-th/upgrade-packs.json";
import editionList from "../src/data/nintendo-th/switch2-editions.json";

const FREE_COUNT = packs.filter((p) => p.price?.kind === "free").length;
const PAID_COUNT = packs.filter((p) => p.price?.kind === "paid").length;
const UNCONFIRMED_COUNT = packs.length - FREE_COUNT - PAID_COUNT;

test.describe("/editions", () => {
  test("lists every edition in the static HTML", async ({ request }) => {
    const html = await (await request.get("/editions")).text();
    expect(html).toContain("Super Mario Bros. Wonder");
    expect(html.match(/<h3>/g)?.length).toBe(editionList.length); // count from data: the weekly import adds editions
    expect(html).toContain("Nintendo eShop ไทย");
    expect(html).not.toContain("USD");
  });

  test("summary counts come from the Thai eShop data", async ({ page }) => {
    await page.goto("/editions");
    await expect(page.getByTestId("price-summary")).toHaveText(`อัปเกรดฟรี ${FREE_COUNT} เกม · เสียเงิน ${PAID_COUNT} เกม · ยังไม่ยืนยัน ${UNCONFIRMED_COUNT} เกม`);
  });

  test("?price=free shows exactly the free packs from the data", async ({ page }) => {
    await page.goto("/editions?price=free");
    await expect(page.getByRole("status")).toHaveText(`พบ ${FREE_COUNT} เกม`);
    await expect(page.getByRole("list").last().getByRole("listitem")).toHaveCount(FREE_COUNT);
  });

  test("sort=price lists free first, then cheapest, unconfirmed last", async ({ page }) => {
    await page.goto("/editions?sort=price");
    const cards = page.getByRole("list").last().getByRole("listitem");
    await expect(cards.first()).toContainText("อัปเกรดฟรี");
    await expect(cards.last()).toContainText("ยังไม่ยืนยัน");
  });

  test("no USD on any card", async ({ page }) => {
    await page.goto("/editions");
    await expect(page.getByRole("list").last()).not.toContainText("USD");
    await expect(page.getByRole("list").last()).not.toContainText("$");
  });

  test("search 'wonder' finds Super Mario Bros. Wonder with a baht price", async ({ page }) => {
    await page.goto("/editions");
    await page.getByRole("searchbox", { name: "ค้นหาเกม" }).fill("wonder");
    const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3, name: /Super Mario Bros\. Wonder/ }) });
    await expect(card).toBeVisible();
    await expect(card).toContainText("฿460");
    await expect(card).not.toContainText("$");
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
      const nav = page.getByRole("navigation", { name: "เมนูหลัก" });
      await nav.getByRole("button", { name: "เครื่องเกม" }).click();
      await nav.getByRole("link", { name: "Switch 2 Edition" }).click();
    }
    await expect(page).toHaveURL(/\/editions$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("no horizontal scroll", async ({ page }) => {
    await page.goto("/editions");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  });
});
