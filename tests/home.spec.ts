import { expect, test } from "@playwright/test";
import nintendoGames from "../src/data/nintendo-th/switch2-games.json";
import nintendoEditions from "../src/data/nintendo-th/switch2-editions.json";
import ps5Games from "../src/data/playstation-th/ps5-games.json";
import pcGames from "../src/data/steam-th/pc-games.json";
import eshopGames from "../src/data/eshop-th/games.json";
import upgradePacks from "../src/data/eshop-th/upgrade-packs.json";
import psStore from "../src/data/psstore-th/games.json";
import xboxGames from "../src/data/msstore-th/xbox-games.json";
import { XBOX_GROUPS } from "../src/lib/xbox";

type Priced = { kind?: string; currency?: string } | null | undefined;
const paid = (p: Priced) => p?.kind === "paid" && (p.currency ?? "THB") === "THB";

// Independent re-count straight from the data files (the page counts through src/lib).
function expectedThb() {
  const gameSlugs = new Set(nintendoGames.map((g) => g.slug));
  const games = (eshopGames as { slug: string; status: string; price: Priced }[]).filter((r) => gameSlugs.has(r.slug) && r.status === "ok" && paid(r.price)).length;
  const editions = new Set(nintendoEditions.map((e) => e.slug));
  const eds = (upgradePacks as { editionSlug: string; status: string; price: Priced; gamePrice?: { status?: string; price: Priced } | null }[])
    .filter((r) => editions.has(r.editionSlug) && ((r.status === "ok" && paid(r.price)) || ((r.gamePrice?.status ?? "ok") === "ok" && paid(r.gamePrice?.price)))).length;
  const ps = (psStore as { slug: string; status: string; editions: { price: Priced }[] }[]).filter((r) => r.status === "ok" && paid(r.editions[0]?.price)).length;
  const pc = (pcGames as { price: { free: boolean; currency?: string } | null }[]).filter((g) => g.price && !g.price.free && g.price.currency === "THB").length;
  const xbox = (xboxGames as { price: { kind: string } | null }[]).filter((g) => g.price?.kind === "paid").length;
  return games + eds + ps + pc + xbox;
}

const EXPECTED_STATS: Record<string, number> = {
  switch2: nintendoGames.length,
  cartridge: nintendoGames.filter((g) => g.formats.includes("cartridge")).length,
  editions: nintendoEditions.length,
  ps5: ps5Games.length,
  pc: pcGames.length,
  xbox: XBOX_GROUPS.length,
  thb: expectedThb(),
};

test.describe("home page", () => {
  test("loads with no console errors and the key content is visible", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(String(e)));

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("รู้ก่อนซื้อ");
    await expect(page.getByRole("search")).toBeVisible();
    await expect(page.locator("canvas")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("nothing overflows sideways (no horizontal scroll)", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("every section is revealed after scrolling to the bottom", async ({ page }) => {
    await page.goto("/");
    const height = await page.evaluate(() => document.body.scrollHeight);
    const step = page.viewportSize()!.height * 0.6;
    for (let y = 0; y < height; y += step) {
      await page.evaluate((v) => window.scrollTo(0, v), y);
      await page.waitForTimeout(120);
    }
    // cards inside the horizontal rail may stay hidden until the rail is swiped
    const hidden = await page.locator("main .reveal:not(.is-in)").evaluateAll(
      (els) => els.filter((e) => !e.closest("[aria-label*='เลื่อน']")).length,
    );
    expect(hidden).toBe(0);
  });

  test("animation stays smooth (above 25 fps)", async ({ page }, testInfo) => {
    await page.goto("/");
    const fps = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let n = 0;
          const t = performance.now();
          const f = () => (++n, performance.now() - t < 2000 ? requestAnimationFrame(f) : resolve(n / 2));
          requestAnimationFrame(f);
        }),
    );
    // CI runners have no GPU, so a 4K page is painted on the CPU (~22 fps there). Real TVs composite on the GPU.
    // On 4K we only check that the loop keeps running; the smoothness budget is checked on the other sizes.
    expect(fps).toBeGreaterThan(testInfo.project.name === "tv4k" ? 12 : 25);
  });

  test("menu works on small screens and links exist on large screens", async ({ page }) => {
    await page.goto("/");
    const burger = page.getByRole("button", { name: /เปิดเมนู/ });
    if (await burger.isVisible()) {
      await burger.click();
      await expect(page.getByRole("navigation", { name: "เมนูมือถือ" })).toBeVisible();
    } else {
      await expect(page.getByRole("navigation", { name: "เมนูหลัก" })).toBeVisible();
    }
  });

  test("rail Next button scrolls the rail and Previous is disabled at the start", async ({ page }) => {
    await page.goto("/");
    const rail = page.getByLabel("รายการเกมเด่น เลื่อนซ้ายขวาได้");
    const next = page.getByRole("button", { name: "ถัดไป" });
    const prev = page.getByRole("button", { name: "ก่อนหน้า" });
    await next.scrollIntoViewIfNeeded();
    await expect(prev).toBeDisabled();
    await next.click();
    await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    await expect(prev).toBeEnabled();
    await rail.focus();
    const before = await rail.evaluate((el) => el.scrollLeft);
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before);
  });

  test("stats come from the data files and each one names its source", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); // no count-up animation
    await page.goto("/");
    for (const [id, value] of Object.entries(EXPECTED_STATS)) {
      const stat = page.locator(`[data-stat="${id}"]`);
      await expect(stat.locator("strong")).toHaveText(value.toLocaleString("th-TH"));
      await expect(stat.locator("small a").first()).toHaveAttribute("href", /^https:\/\//);
    }
    await page.goto("/en");
    await expect(page.locator('[data-stat="thb"] > span').first()).toHaveText("Items with a baht price from official stores");
  });

  test("footer disclaimer names Valve and Microsoft (TH + EN)", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("footer")).toContainText("Valve (Steam)");
    await expect(page.locator("footer")).toContainText("Microsoft (Xbox)");
    await page.goto("/en");
    await expect(page.locator("footer")).toContainText("Valve (Steam), Microsoft (Xbox)");
  });

  test("rail: focus stays on the button when it reaches the end", async ({ page }) => {
    await page.goto("/");
    const rail = page.getByLabel("รายการเกมเด่น เลื่อนซ้ายขวาได้");
    const next = page.getByRole("button", { name: "ถัดไป" });
    const prev = page.getByRole("button", { name: "ก่อนหน้า" });
    await next.scrollIntoViewIfNeeded();
    await rail.evaluate((el) => { el.style.scrollBehavior = "auto"; });
    await next.focus();
    for (let i = 0; i < 40 && (await next.getAttribute("aria-disabled")) !== "true"; i++) {
      await page.keyboard.press("Enter");
      await page.waitForTimeout(150);
    }
    await expect(next).toHaveAttribute("aria-disabled", "true");
    await expect(next).toBeFocused();
    await page.keyboard.press("Enter"); // does nothing, focus is kept
    await expect(next).toBeFocused();
    await expect(prev).toHaveAttribute("aria-disabled", "false");
  });
});
