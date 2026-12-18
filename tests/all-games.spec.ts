import { expect, test } from "@playwright/test";
import { ALL_GAMES } from "../src/lib/all-games";

const cards = (page: import("@playwright/test").Page) => page.locator("main ul li", { has: page.locator("h2") });
// the list is client-filtered: wait until the loading note is gone before reading cards
const ready = (page: import("@playwright/test").Page) => expect(page.getByTestId("list-loading")).toHaveCount(0, { timeout: 15_000 });
const total = (p: string) => ALL_GAMES.filter((g) => g.p === p).length;

test.describe("/games = search across every console", () => {
  test("legacy Switch 2 links redirect 308 to /switch2 and keep the query", async ({ request }) => {
    for (const [from, to] of [
      ["/games?format=cartridge", "/switch2?format=cartridge"],
      ["/games?format=digital&sale=1", "/switch2?format=digital&sale=1"],
      ["/games?box=1", "/switch2?box=1"],
      ["/games?sort=title", "/switch2?sort=title"],
      ["/en/games?format=cartridge", "/en/switch2?format=cartridge"],
    ]) {
      const res = await request.get(from, { maxRedirects: 0 });
      expect(res.status(), from).toBe(308);
      expect(res.headers()["location"], from).toBe(to);
    }
  });

  test("/games without legacy parameters and game pages are not redirected", async ({ request }) => {
    for (const p of ["/games", "/games?platform=ps5", "/games?sale=1", "/games/mario-kart-world"]) {
      expect((await request.get(p, { maxRedirects: 0 })).status(), p).toBe(200);
    }
  });

  test("platform=ps5 shows only PS5 cards", async ({ page }) => {
    await page.goto("/games?platform=ps5");
    await ready(page);
    await expect(page.getByRole("status")).toHaveText(new RegExp(`พบ ${total("ps5")} เกม|แสดง \\d+ จาก ${total("ps5")} เกม`));
    // platform badges only – discount badges ("-60%") share the red style and come and go with real sales
    const badges = (await cards(page).locator(".badge-red").allTextContents()).filter((t) => !/^-\d+%$/.test(t.trim()));
    expect(badges.length).toBeGreaterThan(0);
    expect(new Set(badges)).toEqual(new Set(["PS5"]));
  });

  test("several platforms can be combined", async ({ page }) => {
    await page.goto("/games?platform=ps5&platform=pc");
    await ready(page);
    await expect(page.getByRole("button", { name: /PS5$/ })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: /PC$/ })).toHaveAttribute("aria-pressed", "true");
    const n = total("ps5") + total("pc");
    await expect(page.getByRole("status")).toHaveText(new RegExp(`พบ ${n} เกม|แสดง \\d+ จาก ${n} เกม`));
  });

  test("q=apex finds both Switch 2 and PS5 cards, each with a text platform badge", async ({ page }) => {
    await page.goto("/games?q=apex");
    await ready(page);
    const badges = new Set(await cards(page).locator(".badge-red").allTextContents());
    expect(badges.has("Switch 2")).toBe(true);
    expect(badges.has("PS5")).toBe(true);
  });

  test("thai=1 keeps only games with Thai confirmed, sale=1 only discounted ones", async ({ page }) => {
    await page.goto("/games?thai=1&platform=ps5&platform=pc");
    await ready(page);
    for (const t of await cards(page).allTextContents()) expect(t).toContain("มีภาษาไทย");
    await page.goto("/games?sale=1");
    await ready(page);
    for (const t of await cards(page).allTextContents()) expect(t).toMatch(/-\d+%/);
  });

  test("filter chips and search update the URL", async ({ page }) => {
    await page.goto("/games");
    await page.getByRole("button", { name: "PC", exact: true }).click();
    await expect(page).toHaveURL(/platform=pc/);
    await page.getByRole("searchbox", { name: "ค้นหาเกม" }).fill("cyberpunk");
    await expect(page).toHaveURL(/q=cyberpunk/);
    await expect(page.getByRole("heading", { level: 2, name: /Cyberpunk/ }).first()).toBeVisible();
  });

  test("Show more pages through the URL", async ({ page }) => {
    await page.goto("/games");
    await ready(page);
    const first = await cards(page).count();
    await page.getByRole("link", { name: "ดูเพิ่ม" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect.poll(() => cards(page).count()).toBeGreaterThan(first);
  });

  test("no horizontal scroll", async ({ page }) => {
    await page.goto("/games");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  });
});

test.describe("navigation", () => {
  test("/xbox is the Xbox list with the Xbox theme", async ({ page }) => {
    await page.goto("/xbox");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("เกม Xbox ยอดนิยมในไทย");
    await expect(page.locator('[data-platform="xbox"]')).toHaveCount(1);
  });

  test("/switch2 uses the nintendo theme", async ({ page }) => {
    await page.goto("/switch2");
    await expect(page.locator('[data-platform="nintendo"]')).toHaveCount(1);
  });

  test("menu does not overflow and every item is reachable and focusable", async ({ page }, info) => {
    await page.goto("/");
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await overflow()).toBeLessThanOrEqual(1);
    const names = ["หน้าแรก", "Switch 2", "Switch 2 Edition", "PS5", "PC", "Xbox", "ค้นหาทุกเครื่อง", "เกี่ยวกับเรา"];
    const burger = page.getByRole("button", { name: /เปิดเมนู/ });
    if (await burger.isVisible()) {
      await burger.click();
      const nav = page.getByRole("navigation", { name: "เมนูมือถือ" });
      for (const n of names) await expect(nav.getByRole("link", { name: n, exact: true })).toBeVisible();
    } else {
      const nav = page.getByRole("navigation", { name: "เมนูหลัก" });
      const drop = nav.getByRole("button", { name: "เครื่องเกม" });
      await expect(drop).toHaveAttribute("aria-expanded", "false");
      await drop.focus();
      await page.keyboard.press("Enter");
      await expect(drop).toHaveAttribute("aria-expanded", "true");
      for (const n of ["Switch 2", "Switch 2 Edition", "PS5", "PC", "Xbox"]) {
        await page.keyboard.press("Tab");
        await expect(nav.getByRole("link", { name: n, exact: true })).toBeFocused();
      }
      await page.keyboard.press("Escape");
      await expect(drop).toHaveAttribute("aria-expanded", "false");
      await expect(drop).toBeFocused();
      for (const n of ["หน้าแรก", "ค้นหาทุกเครื่อง", "เกี่ยวกับเรา"]) await expect(nav.getByRole("link", { name: n, exact: true })).toBeVisible();
    }
    expect(await overflow(), info.project.name).toBeLessThanOrEqual(1);
  });
});
