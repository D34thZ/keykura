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
    for (const p of ["/en", "/en/about", "/en/pc", "/en/games", "/en/switch2", "/en/editions", "/en/playstation"]) {
      await page.goto(p);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, p).toBeLessThanOrEqual(0);
    }
  });

  test.describe("round 2: games, detail pages, editions, PS5, PC", () => {
    // \u0E3F is the baht sign ฿ – it is a currency symbol, not Thai text, and appears in English prices too
    const THAI = /[\u0E00-\u0E3E\u0E40-\u0E7F]/;

    test("/en/switch2?format=cartridge: English heading, filters and cards", async ({ page }) => {
      await page.goto("/en/switch2?format=cartridge");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("All Switch 2 games in Thailand");
      await expect(page.getByRole("button", { name: "Has a cartridge" })).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("button", { name: "Download only" })).toBeVisible();
      await expect(page.getByRole("searchbox", { name: "Search games" })).toBeVisible();
      await expect(page.getByText("71 games found")).toBeVisible();
      await expect(page.getByText("Cartridge · Pending check").first()).toBeVisible();
      await expect(page.getByRole("note")).toHaveCount(0);
      await expect(page.locator("main a[href^='/en/games/']").first()).toBeVisible();
    });

    test("/en/games/god-of-war-ragnarok: Thai version + Not confirmed, links stay English", async ({ page }) => {
      await page.goto("/en/games/god-of-war-ragnarok");
      await expect(page.getByText("Thai version").first()).toBeVisible();
      await expect(page.getByText("Not confirmed").first()).toBeVisible();
      await expect(page.getByRole("link", { name: "Found a mistake?" })).toHaveAttribute("href", "/en/about#report");
      await expect(page.getByRole("link", { name: "PS5 games" })).toHaveAttribute("href", "/en/playstation");
      await expect(page.getByRole("navigation", { name: "breadcrumb" }).getByRole("link", { name: "Home", exact: true })).toHaveAttribute("href", "/en");
      const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
      expect(ld.inLanguage).toBe("en");
      await expect(page).toHaveTitle(/Thai support and details on PS4 \+ PS5 \| Keykura$/);
    });

    test("Thai detail page keeps inLanguage th and Thai links", async ({ page }) => {
      await page.goto("/games/mario-kart-world");
      const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
      expect(ld.inLanguage).toBe("th");
      await expect(page.getByRole("link", { name: "เจอข้อมูลผิด?" })).toHaveAttribute("href", "/about#report");
    });

    test("/en/games/<switch 2 game> keeps the 'cartridge not verified' condition", async ({ page }) => {
      await page.goto("/en/games/mario-kart-world");
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Mario Kart World");
      await expect(page.getByText(/Nintendo TH says a “cartridge” version exists\. We still need to check a real box/)).toBeVisible();
      await expect(page.getByText("Download from the Nintendo eShop")).toBeVisible();
      await expect(page).toHaveTitle(/Cartridge or download\? \| Keykura$/);
    });

    test("/en/pc?sale=1: On sale filter, % badges, baht amounts", async ({ page }) => {
      await page.goto("/en/pc?sale=1");
      await expect(page.getByRole("button", { name: "On sale" })).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".badge", { hasText: "%" }).first()).toBeVisible();
      await expect(page.getByText(/฿[\d,]+/).first()).toBeVisible();
    });

    test("/en/pc detail: price, reviews and sources in English", async ({ page }) => {
      await page.goto("/en/pc");
      const href = await page.locator("main ul a[href^='/en/games/']").first().getAttribute("href");
      await page.goto(href!);
      await expect(page.getByRole("heading", { name: "Thai Steam price" })).toBeVisible();
      await expect(page.locator("p", { hasText: "Thai Steam price as of" })).toContainText(/as of \d{1,2} [A-Z][a-z]{2} \d{4}/);
      await expect(page.getByText("PC discs in Thailand")).toBeVisible();
    });

    test("/en/editions has no untranslated bar and explains baht prices", async ({ page }) => {
      await page.goto("/en/editions");
      await expect(page.getByRole("note")).toHaveCount(0);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Switch 2 Edition games");
      await expect(page.getByText(/Prices are in Thai baht from the Thai Nintendo eShop/)).toBeVisible();
      await expect(page.getByRole("button", { name: "Free upgrade" })).toBeVisible();
    });

    test("/en/guides/game-key-card is English", async ({ page }) => {
      await page.goto("/en/guides/game-key-card");
      await expect(page.getByRole("heading", { name: "How to read a game box" })).toBeVisible();
    });

    test("language button on /en/games/<slug> goes back to /games/<slug>", async ({ page }) => {
      await page.goto("/en/games/mario-kart-world");
      await page.getByRole("link", { name: "เปลี่ยนเป็นภาษาไทย" }).click();
      await expect(page).toHaveURL(/\/games\/mario-kart-world$/);
      await expect(page.locator("html")).toHaveAttribute("lang", "th");
    });

    test("unknown slug is a real 404 in both languages", async ({ request }) => {
      expect((await request.get("/games/xxx")).status()).toBe(404);
      expect((await request.get("/en/games/xxx")).status()).toBe(404);
    });

    test("no Thai letters in headings, labels, badges, buttons and chips on /en pages", async ({ page }) => {
      const pages = [
        "/en/games", "/en/switch2", "/en/xbox", "/en/editions", "/en/playstation", "/en/pc", "/en/guides/game-key-card",
        "/en/games/mario-kart-world", "/en/games/god-of-war-ragnarok",
      ];
      // a Switch 2 Edition page and a PC page
      await page.goto("/en/editions");
      pages.push((await page.locator("main ul a[href^='/en/games/']").first().getAttribute("href"))!);
      await page.goto("/en/pc");
      pages.push((await page.locator("main ul a[href^='/en/games/']").first().getAttribute("href"))!);
      for (const p of pages) {
        await page.goto(p);
        // product names / original data (card titles, h1 of PS5 items, product-name notes) are source data and are not checked
        const texts = await page
          // card titles (main ul li h2) are game names from the data source, not UI text
          .locator("main h2:not(main ul li h2), main legend, main label, main .badge, main button, main summary, main .eyebrow, main nav[aria-label] a, main p[role='status']")
          .allInnerTexts();
        const bad = texts.filter((t) => THAI.test(t));
        expect(bad, p).toEqual([]);
        expect(await page.locator("main h1, main h2").first().innerText(), p).toBeTruthy();
      }
    });
  });
});
