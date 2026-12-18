import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import langs from "../src/data/nintendo-th/languages.json";
import games from "../src/data/nintendo-th/switch2-games.json";
import editions from "../src/data/nintendo-th/switch2-editions.json";

// Thai-language info for Switch 2 games / Editions comes from the Nintendo TH catalogue (languages.json).
// The source never splits text and voice, so the site only says "Thai listed" / "no Thai" / "not confirmed".
const any = new Map(langs.map((r) => [r.slug, r.thai.any]));
const gameSlugs = games.map((g) => g.slug);
const editionSlugs = editions.map((e) => e.slug);
const thaiGames = gameSlugs.filter((s) => any.get(s) === true).length;
const thaiEditions = editionSlugs.filter((s) => any.get(s) === true).length;
const noThai = gameSlugs.find((s) => any.get(s) === false)!;
const unknown = gameSlugs.find((s) => (any.get(s) ?? null) === null)!;

test.describe("Switch 2 Thai language (Nintendo TH catalogue)", () => {
  test("data sanity: there are Thai, no-Thai and unconfirmed games", () => {
    expect(thaiGames).toBeGreaterThan(0);
    expect(noThai).toBeTruthy();
    expect(unknown).toBeTruthy();
  });

  test("/switch2?thai=1 shows exactly the games that list Thai", async ({ page }) => {
    await page.goto("/switch2?thai=1");
    await expect(page.getByRole("status")).toHaveText(`พบ ${thaiGames} เกม`);
    await expect(page.getByRole("button", { name: "มีภาษาไทย" })).toHaveAttribute("aria-pressed", "true");
  });

  test("/editions?thai=1 shows exactly the Editions that list Thai", async ({ page }) => {
    await page.goto("/editions?thai=1");
    await expect(page.getByRole("status")).toHaveText(`พบ ${thaiEditions} เกม`);
  });

  test("toggling the Thai chip updates the URL", async ({ page }) => {
    await page.goto("/switch2");
    await page.getByRole("button", { name: "มีภาษาไทย" }).click();
    await expect(page).toHaveURL(/thai=1/);
    await expect(page.getByRole("status")).toHaveText(`พบ ${thaiGames} เกม`);
  });

  test("/games?platform=switch2&thai=1 includes Switch 2 games", async ({ page }) => {
    await page.goto("/games?platform=switch2&thai=1");
    await expect(page.getByRole("status")).toContainText(String(thaiGames));
    await expect(page.getByText("Switch 2 ยังไม่มีข้อมูลภาษา")).toHaveCount(0);
  });

  test("mario-kart-world: Thai listed, honest about text vs voice, source + date", async ({ page }) => {
    await page.goto("/games/mario-kart-world");
    await expect(page.getByRole("heading", { level: 2, name: "ภาษาไทย" })).toBeVisible();
    await expect(page.getByText("มีภาษาไทย").first()).toBeVisible();
    await expect(page.getByText("ไม่ได้ระบุว่าเป็นข้อความหรือเสียง")).toBeVisible();
    await expect(page.getByRole("link", { name: "Nintendo TH – ภาษาที่รองรับ" })).toHaveAttribute("href", "https://www.nintendo.com/th/");
  });

  test("a game without Thai says 'ไม่มีภาษาไทย'", async ({ page }) => {
    await page.goto(`/games/${noThai}`);
    await expect(page.getByText("ไม่มีภาษาไทย (ตามแคตตาล็อก Nintendo TH)")).toBeVisible();
  });

  test("a game with no language record says 'ยังไม่ยืนยัน'", async ({ page }) => {
    await page.goto(`/games/${unknown}`);
    await expect(page.getByText("ภาษาไทย: ยังไม่ยืนยัน")).toBeVisible();
  });

  test("/en/games/mario-kart-world is in English", async ({ page }) => {
    await page.goto("/en/games/mario-kart-world");
    await expect(page.getByRole("heading", { level: 2, name: "Thai language" })).toBeVisible();
    await expect(page.getByText("does not say whether text or voice")).toBeVisible();
    await page.goto("/en/switch2?thai=1");
    await expect(page.getByRole("status")).toHaveText(`${thaiGames} games found`);
  });

  test("/about lists the language source", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByRole("link", { name: "แคตตาล็อก Nintendo TH – ภาษาที่รองรับ" })).toBeVisible();
  });

  for (const path of ["/switch2?thai=1", "/editions?thai=1", "/games/mario-kart-world", `/games/${noThai}`, `/games/${unknown}`, "/en/games/mario-kart-world"]) {
    test(`axe + no horizontal scroll: ${path}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      await page.locator("h1").first().waitFor();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
      const bad = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  }
});
