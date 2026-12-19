import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { ALL_IMAGE_HOSTS, IMAGE_CREDIT } from "../src/lib/cover";

// Cover images (AGENTS.md rule 6): hotlinked from the stores' own CDNs only, always credited, and a broken image
// must fall back to our tile with no broken-image icon. The checks adapt to the data: until an importer run has put
// `image` into the JSON the lists simply show fallbacks (the fallback assertions still run).
const LISTS = ["/switch2", "/editions", "/playstation", "/pc", "/xbox", "/games"];
const CREDITS = Object.values(IMAGE_CREDIT).flatMap((c) => [c.th, c.en]);

async function imgs(page: Page) {
  return page.$$eval('[data-cover="image"] img', (els) =>
    els.map((e) => ({
      src: (e as HTMLImageElement).src,
      alt: (e as HTMLImageElement).alt,
      credit: e.parentElement?.querySelector("small")?.textContent ?? "",
    })),
  );
}

test("cards with an image: allowlisted https src, alt and a store credit", async ({ page }) => {
  for (const path of LISTS) {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await page.locator("[data-cover]").first().waitFor();
    for (const i of await imgs(page)) {
      const u = new URL(i.src);
      expect(u.protocol).toBe("https:");
      expect(ALL_IMAGE_HOSTS).toContain(u.hostname);
      expect(i.alt).toMatch(/^ภาพปก .+/);
      expect(CREDITS.some((c) => i.credit.includes(c)), `credit "${i.credit}" on ${path}`).toBe(true);
    }
  }
});

test("cards without an image show our tile (initials, aria-hidden), not an empty frame", async ({ page }) => {
  await page.goto("/switch2", { waitUntil: "domcontentloaded" });
  await page.locator("[data-cover]").first().waitFor();
  const tile = page.locator('[data-cover="fallback"]').first();
  if (await tile.count()) {
    await expect(tile.locator("span[aria-hidden='true']")).toHaveCount(1);
    expect((await tile.boundingBox())?.height ?? 0).toBeGreaterThan(40);
  }
});

test("images that fail to load fall back to the tile (no broken image)", async ({ page }) => {
  await page.route((url) => ALL_IMAGE_HOSTS.includes(url.hostname), (route) => route.abort());
  for (const path of ["/switch2", "/pc", "/games/peak-pc"]) {
    await page.goto(path, { waitUntil: "load" });
    // lazy images only start (and fail) once near the viewport: bring the first one into view, let the error handler run
    const total = await page.locator("[data-cover] img").count();
    if (total) {
      await page.locator("[data-cover] img").first().scrollIntoViewIfNeeded().catch(() => {});
      await expect.poll(() => page.locator("[data-cover] img").count(), { message: `no <img> was removed on ${path}`, timeout: 8000 }).toBeLessThan(total);
    }
    // nothing that is on screen may still be an <img> (images never scrolled to are pending, not broken)
    // several on-screen images fail one after another (bigger screens show more): wait for all of them, don't race them
    const onScreen = () => page.$$eval("[data-cover] img", (els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).length);
    await expect.poll(onScreen, { message: `broken <img> on screen at ${path}`, timeout: 8000 }).toBe(0);
    // the credit lives and dies with its image: never a credit on a tile that has no image
    expect(await page.locator("[data-cover] small").count(), `credit count != image count on ${path}`).toBe(await page.locator("[data-cover] img").count());
    await expect(page.locator("[data-cover]").first()).toBeVisible();
  }
});

test("game page head: main image is eager + high priority, credit shown, no horizontal scroll, axe clean", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/games/peak-pc", { waitUntil: "domcontentloaded" });
  const hero = page.locator("[data-cover]").first();
  await expect(hero).toBeVisible();
  const img = hero.locator("img");
  if (await img.count()) {
    await expect(img).toHaveAttribute("loading", "eager");
    await expect(img).toHaveAttribute("fetchpriority", "high");
    await expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
    await expect(hero.locator("small")).toContainText(/ภาพ: /);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const results = await new AxeBuilder({ page }).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

test("list images are lazy with a reserved box (CLS stays ~0)", async ({ page }) => {
  await page.goto("/switch2", { waitUntil: "domcontentloaded" });
  await page.locator("[data-cover]").first().waitFor();
  for (const el of await page.$$('[data-cover="image"] img')) {
    expect(await el.getAttribute("loading")).toBe("lazy");
    expect(await el.getAttribute("decoding")).toBe("async");
  }
  const boxes = await page.$$eval("[data-cover]", (els) => els.slice(0, 8).map((e) => getComputedStyle(e).aspectRatio));
  for (const b of boxes) expect(b).not.toBe("auto");
});

test("/about explains cover images and how to ask for removal", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("heading", { name: "ภาพและวิดีโอเกม" })).toBeVisible();
  await expect(page.locator("#covers")).toContainText("นำภาพ");
});
