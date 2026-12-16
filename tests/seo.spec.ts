import { expect, test } from "@playwright/test";
import { CATALOG } from "../src/lib/catalog";

const production = process.env.SITE_ENV === "production";

test.describe("SEO", () => {
  test("sitemap lists Thai (no /th) and /en URLs with hreflang, one entry per game page", async ({ request }) => {
    const res = await request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    const xml = await res.text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toContain("https://keykura.com/games");
    expect(locs).toContain("https://keykura.com/en/games");
    expect(xml).toContain('hreflang="th"');
    expect(xml).toContain('hreflang="en"');
    expect(xml).toContain('hreflang="x-default"');
    expect(xml).not.toMatch(/keykura\.com\/th(\/|"|<)/);
    const gameLocs = locs.filter((l) => /\/games\/[^/]+$/.test(l));
    expect(gameLocs.length).toBe(CATALOG.length * 2);
    expect(locs.length).toBeLessThan(50_000);
  });

  test("robots.txt follows SITE_ENV", async ({ request }) => {
    const txt = await (await request.get("/robots.txt")).text();
    if (production) {
      expect(txt).toContain("Allow: /");
      expect(txt).toContain("Sitemap: https://keykura.com/sitemap.xml");
    } else {
      expect(txt).toContain("Disallow: /");
      expect(txt).not.toContain("Sitemap:");
    }
  });

  for (const [path, locale, canonical] of [
    ["/games/mario-kart-world", "th_TH", "https://keykura.com/games/mario-kart-world"],
    ["/en/games/mario-kart-world", "en_GB", "https://keykura.com/en/games/mario-kart-world"],
  ] as const) {
    test(`${path}: canonical, og:locale, twitter card, robots`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical);
      await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", locale);
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
      const robots = page.locator('meta[name="robots"]');
      if (production) await expect(robots).toHaveCount(0);
      else await expect(robots).toHaveAttribute("content", /noindex/);
    });
  }

  test("home has WebSite (SearchAction) and Organization JSON-LD", async ({ page }) => {
    await page.goto("/");
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? "[]");
    const site = ld.find((x: { "@type": string }) => x["@type"] === "WebSite");
    const org = ld.find((x: { "@type": string }) => x["@type"] === "Organization");
    expect(site.potentialAction.target).toBe("https://keykura.com/games?q={search_term_string}");
    expect(org.name).toBe("Keykura");
  });

  test("manifest is served", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.status()).toBe(200);
    expect((await res.json()).theme_color).toBe("#E3262F");
  });

  test("titles and descriptions are unique across static pages", async ({ page }) => {
    const seen = new Set<string>();
    for (const p of ["/", "/games", "/editions", "/playstation", "/pc", "/guides/game-key-card", "/about"]) {
      await page.goto(p);
      const key = `${await page.title()}|${await page.locator('meta[name="description"]').getAttribute("content")}`;
      expect(seen.has(key), p).toBe(false);
      seen.add(key);
    }
  });
});
