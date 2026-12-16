import { expect, test } from "@playwright/test";

test.describe("i18n (TH default, EN under /en)", () => {
  test("/en is English: html lang, heading, English links", async ({ page }) => {
    await page.goto("/en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Know before you buy");
    await expect(page.getByRole("link", { name: "About" }).first()).toHaveAttribute("href", "/en/about");
    await expect(page.getByRole("link", { name: "Keykura home" })).toHaveAttribute("href", "/en");
  });

  test("Thai URLs stay Thai and /th/... is not public", async ({ page, request }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "th");
    await expect(page).toHaveURL(/\/$/);
    const r = await request.get("/th/about", { maxRedirects: 0 });
    expect(r.status()).toBe(308);
    expect(r.headers()["location"]).toMatch(/\/about$/);
  });

  test("language button: /about -> /en/about and back, keeps the query string", async ({ page }) => {
    await page.goto("/about");
    const toEn = page.getByRole("link", { name: "Switch to English" });
    await expect(toEn).toHaveText("EN");
    await expect(toEn).toHaveAttribute("hreflang", "en");
    const box = await toEn.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.width).toBeGreaterThanOrEqual(44);
    await toEn.click();
    await expect(page).toHaveURL(/\/en\/about$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("What is Keykura?");
    const toTh = page.getByRole("link", { name: "เปลี่ยนเป็นภาษาไทย" });
    await expect(toTh).toHaveText("ไทย");
    await toTh.click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "th");

    await page.goto("/pc?q=forza&sale=1");
    await expect(page.getByRole("link", { name: "Switch to English" })).toHaveAttribute("href", "/en/pc?q=forza&sale=1");
  });

  test("language button is reachable on the phone layout too", async ({ page }) => {
    await page.goto("/en/about");
    await expect(page.getByRole("link", { name: "เปลี่ยนเป็นภาษาไทย" })).toBeVisible();
  });

  test("Accept-Language: en does not change the Thai home", async ({ browser }) => {
    const ctx = await browser.newContext({ locale: "en-US", extraHTTPHeaders: { "Accept-Language": "en-US,en;q=0.9" } });
    const page = await ctx.newPage();
    const res = await page.goto("/");
    expect(new URL(page.url()).pathname).toBe("/");
    expect(res!.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", "th");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("รู้ก่อนซื้อ");
    await ctx.close();
  });

  test("hreflang + canonical in <head>", async ({ page }) => {
    for (const [path, th, en, canonical] of [
      ["/about", "/about", "/en/about", "/about"],
      ["/en/about", "/about", "/en/about", "/en/about"],
      ["/", "/", "/en", "/"],
    ]) {
      await page.goto(path);
      const href = (sel: string) => page.locator(sel).getAttribute("href");
      expect(await href('link[rel="alternate"][hreflang="th"]')).toMatch(new RegExp(`${th === "/" ? "keykura.com/?" : th}$`));
      expect(await href('link[rel="alternate"][hreflang="en"]')).toContain(en);
      expect(await href('link[rel="alternate"][hreflang="x-default"]')).toBe(await href('link[rel="alternate"][hreflang="th"]'));
      expect(await href('link[rel="canonical"]')).toMatch(new RegExp(`${canonical === "/" ? "keykura.com/?" : canonical}$`));
    }
  });

  test("/en/pc shows the not-yet-translated note; Thai /pc does not", async ({ page }) => {
    await page.goto("/en/pc");
    await expect(page.getByRole("note")).toHaveText("This page is not yet available in English");
    await page.goto("/pc");
    await expect(page.getByRole("note")).toHaveCount(0);
  });

  test("English about: statuses, form labels, English dates", async ({ page }) => {
    await page.goto("/en/about");
    for (const b of ["Verified", "Pending check", "Not confirmed"]) {
      await expect(page.locator(".badge", { hasText: new RegExp(`^${b}$`) })).toBeVisible();
    }
    await expect(page.getByLabel("Game name or link to the game page")).toBeVisible();
    await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
    await expect(page.locator("time").first()).toHaveText(/^\d{1,2} [A-Z][a-z]{2} \d{4}$/);
  });

  test("English 404", async ({ page }) => {
    const res = await page.goto("/en/no-such-page");
    expect(res!.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  });

  test("Thai 404", async ({ page }) => {
    const res = await page.goto("/no-such-page");
    expect(res!.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("ไม่พบหน้านี้");
  });

  test("no horizontal scroll on /en pages", async ({ page }) => {
    for (const p of ["/en", "/en/about", "/en/pc"]) {
      await page.goto(p);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, p).toBeLessThanOrEqual(0);
    }
  });
});
