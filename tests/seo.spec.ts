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
    expect(locs).toContain("https://keykura.com/switch2");
    expect(locs).toContain("https://keykura.com/en/switch2");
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
    for (const p of ["/", "/games", "/switch2", "/editions", "/playstation", "/pc", "/guides/game-key-card", "/about"]) {
      await page.goto(p);
      const key = `${await page.title()}|${await page.locator('meta[name="description"]').getAttribute("content")}`;
      expect(seen.has(key), p).toBe(false);
      seen.add(key);
    }
  });

  // One sample per platform kind (Switch 2 game, Edition, PS5, PC), in both languages.
  const samples = (["game", "edition", "ps5", "pc"] as const).map((k) => CATALOG.find((e) => e.kind === k)!.slug);
  for (const slug of samples) {
    for (const prefix of ["", "/en"]) {
      test(`${prefix}/games/${slug}: og:image + twitter:image are 1200x630 PNGs that load`, async ({ page, request }) => {
        await page.goto(`${prefix}/games/${slug}`);
        for (const sel of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
          const url = new URL((await page.locator(sel).getAttribute("content"))!);
          expect(url.origin).toBe("https://keykura.com"); // absolute, from the single site URL
          expect(url.pathname).not.toMatch(/^\/th(\/|$)/); // Thai image URLs carry no /th
          const res = await request.get(url.pathname); // served by this test server, not the public domain
          expect(res.status(), sel).toBe(200);
          expect(res.headers()["content-type"]).toContain("image/png");
          const png = await res.body();
          expect(png.readUInt32BE(16)).toBe(1200); // IHDR width
          expect(png.readUInt32BE(20)).toBe(630); // IHDR height
        }
      });
    }
  }

  test("section pages have their own og:image", async ({ page, request }) => {
    for (const p of ["/", "/games", "/switch2", "/editions", "/playstation", "/pc", "/about", "/en/games", "/en/switch2"]) {
      await page.goto(p);
      const url = new URL((await page.locator('meta[property="og:image"]').getAttribute("content"))!);
      expect((await request.get(url.pathname)).status(), p).toBe(200);
    }
  });

  test("Organization.logo is a PNG that loads; manifest has PNG icons", async ({ page, request }) => {
    await page.goto("/");
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? "[]");
    const org = ld.find((x: { "@type": string }) => x["@type"] === "Organization");
    expect(org.logo).toMatch(/\.png$/);
    const res = await request.get(new URL(org.logo).pathname);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
    const icons = (await (await request.get("/manifest.webmanifest")).json()).icons as { src: string; sizes: string }[];
    for (const size of ["192x192", "512x512"]) {
      const icon = icons.find((i) => i.sizes === size && i.src.endsWith(".png"));
      expect(icon, size).toBeTruthy();
      expect((await request.get(icon!.src)).status()).toBe(200);
    }
  });
});
