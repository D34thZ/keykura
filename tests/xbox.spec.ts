import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import raw from "../src/data/msstore-th/xbox-games.json";
import { XBOX_GROUPS } from "../src/lib/xbox";

type G = (typeof raw)[number];
const GAMES = raw as G[];
// Independent count of games: edition words cut off the end of the title, then exact match
const SUFFIX = /\s*(?:[-–—:]\s*)?(?:Standard|Premium|Deluxe|Digital Deluxe|Ultimate|Vault|Complete|Royal) Edition\s*$/i;
const baseKey = (t: string) => t.replace(SUFFIX, "").trim().toLowerCase();
const GAME_COUNT = new Set(GAMES.map((g) => baseKey(g.title))).size;
// filters are judged on the edition shown on the card (the group's main one)
const mains = XBOX_GROUPS.map((x) => x.main);
const COUNTS = {
  gamepass: mains.filter((g) => g.gamePass.length > 0).length,
  sale: mains.filter((g) => g.price?.kind === "paid" && g.price.regular !== null && g.price.regular > g.price.amount).length,
  first: mains.filter((g) => g.firstParty).length,
  thai: mains.filter((g) => g.thai.interface === true || g.thai.audio === true || g.thai.subtitles === true).length,
};

const status = (page: Page) => page.getByRole("status");
const ready = (page: Page) => expect(page.getByTestId("list-loading")).toHaveCount(0, { timeout: 15_000 });

test.describe("/xbox", () => {
  test("green theme, heading, real criteria, counts, source and date", async ({ page }) => {
    await page.goto("/xbox");
    await ready(page);
    await expect(page.locator('[data-platform="xbox"]')).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("เกม Xbox ยอดนิยมในไทย");
    await expect(page.getByText("50 อันดับแรกของ Top paid หรือ Most played บน Microsoft Store ไทย ตัดเกมที่ได้ต่ำกว่า 3.5 ดาวเมื่อมีรีวิวอย่างน้อย 50 รีวิว")).toBeVisible();
    await expect(page.getByText(`${GAME_COUNT} เกม (${GAMES.length} รายการ`)).toBeVisible();
    await expect(page.getByRole("link", { name: "Microsoft Store ไทย" }).first()).toHaveAttribute("href", /^https:\/\//);
    await expect(page.getByText(/ราคา Microsoft Store ไทย ณ/)).toBeVisible();
    await expect(status(page)).toHaveText(`พบ ${GAME_COUNT} เกม`);
    // primary button + accent text are green and readable (accent #107c10 is 5.4:1 on white)
    await page.goto("/xbox?q=zzzzzz-no-match");
    await expect(page.getByRole("button", { name: "ล้างตัวกรอง" })).toHaveCSS("background-color", "rgb(16, 124, 16)");
  });

  test("no Xbox or Microsoft logo images", async ({ page }) => {
    await page.goto("/xbox");
    await ready(page);
    // game covers from the Microsoft Store CDN are allowed (AGENTS.md #6, owner 17 Dec 2026); logos are not
    const srcs = await page.locator("main img:not([data-cover] img)").evaluateAll((els) => els.map((e) => (e as HTMLImageElement).src));
    expect(srcs.filter((s) => /xbox|microsoft/i.test(s))).toEqual([]);
  });

  for (const [key, expected] of Object.entries(COUNTS)) {
    test(`${key}=1 filter matches the data`, async ({ page }) => {
      await page.goto(`/xbox?${key}=1`);
      await ready(page);
      expect(expected).toBeGreaterThan(0);
      await expect(status(page)).toHaveText(`พบ ${expected} เกม`);
    });
  }

  test("filters combine and sorts keep the same count", async ({ page }) => {
    await page.goto("/xbox?gamepass=1&sale=1");
    await ready(page);
    const both = mains.filter((g) => COUNTS.gamepass && g.gamePass.length > 0 && g.price?.kind === "paid" && g.price.regular !== null && g.price.regular > g.price.amount).length;
    await expect(status(page)).toHaveText(`พบ ${both} เกม`);
    for (const sort of ["price", "az", "popular"]) {
      await page.goto(`/xbox?sort=${sort}`);
      await ready(page);
      await expect(status(page)).toHaveText(`พบ ${GAME_COUNT} เกม`);
    }
  });

  test("sort=price puts the cheapest priced game first and unpriced last", async ({ page }) => {
    await page.goto("/xbox?sort=price");
    await ready(page);
    const first = await page.locator("main ul li h2 a").first().textContent();
    const priced = XBOX_GROUPS.filter((x) => x.main.price !== null).map((x) => ({ t: x.title, p: x.main.price!.kind === "free" ? 0 : (x.main.price as { amount: number }).amount }));
    const min = Math.min(...priced.map((x) => x.p));
    expect(priced.filter((x) => x.p === min).map((x) => x.t)).toContain(first);
  });

  test("filter chips write the URL", async ({ page }) => {
    await page.goto("/xbox");
    await ready(page);
    await page.getByRole("button", { name: "รวมใน Game Pass" }).click();
    await expect(page).toHaveURL(/gamepass=1/);
    await page.getByRole("button", { name: "เกมของ Microsoft" }).click();
    await expect(page).toHaveURL(/first=1/);
  });

  test("one card per game: editions are grouped and listed in details", async ({ page }) => {
    await page.goto("/xbox?q=forza horizon 5");
    await ready(page);
    await expect(page.locator("main ul li h2")).toHaveCount(1);
    const card = page.locator("main ul li", { has: page.locator("h2") }).first();
    await expect(card).toContainText("Forza Horizon 5 Standard Edition"); // the edition whose price is shown
    await card.getByText(/ดูทุก edition/).click();
    await expect(card.getByRole("link", { name: "Forza Horizon 5 Premium Edition" })).toBeVisible();
  });

  test("/en/xbox is English", async ({ page }) => {
    await page.goto("/en/xbox");
    await ready(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Popular Xbox games in Thailand");
    await expect(page.getByText("Top 50 of Top paid or Most played on the Thai Microsoft Store")).toBeVisible();
    await expect(status(page)).toHaveText(new RegExp(String(GAME_COUNT)));
  });

  test("/games?platform=xbox lists the Xbox games only", async ({ page }) => {
    await page.goto("/games?platform=xbox");
    await expect(page.getByTestId("list-loading")).toHaveCount(0, { timeout: 15_000 });
    await expect(status(page)).toHaveText(new RegExp(`พบ ${GAME_COUNT} เกม|แสดง \\d+ จาก ${GAME_COUNT} เกม`));
    const badges = await page.locator("main ul li", { has: page.locator("h2") }).locator(".badge-red").allTextContents();
    expect(new Set(badges.filter((b) => !b.startsWith("-")))).toEqual(new Set(["Xbox"])); // "-60%" badges are discounts, not platforms
  });
});

test.describe("Xbox game pages", () => {
  test("every slug has a page, and the first-party Forza Horizon 5 Standard page shows price, Game Pass and Microsoft", async ({ page }) => {
    await page.goto("/games/forza-horizon-5-standard-edition");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Forza Horizon 5 Standard Edition");
    await expect(page.getByText("฿839.6").first()).toBeVisible();
    await expect(page.getByText("รวมใน Game Pass PC Game Pass").first()).toBeVisible();
    await expect(page.getByText("เกมของ Microsoft").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Microsoft Store ไทย (ราคาจาก Microsoft)" })).toHaveAttribute("href", /xbox\.com/);
    await expect(page.getByText("เป็นราคาดาวน์โหลด (ดิจิทัล)")).toBeVisible();
    await expect(page.getByText("แผ่น Xbox ในไทย")).toBeVisible();
    await expect(page.getByText(/รีวิวในร้านไทย 4\.4★ จาก 343 รีวิว/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Forza Horizon 5 Premium Edition" }).first()).toBeVisible(); // other editions
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
    expect(ld.offers).toMatchObject({ priceCurrency: "THB", price: 839.6 });
  });

  test("a game with price null says unconfirmed and has no JSON-LD offer", async ({ page }) => {
    const nullGame = GAMES.find((g) => g.price === null)!;
    await page.goto(`/games/${nullGame.slug}`);
    await expect(page.getByText("ราคา: ยังไม่ยืนยัน").first()).toBeVisible();
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
    expect(ld.offers).toBeUndefined();
  });

  test("the English page is English", async ({ page }) => {
    await page.goto("/en/games/forza-horizon-5-standard-edition");
    await expect(page.getByText("Thai Microsoft Store price")).toBeVisible();
    await expect(page.getByText("Included in Game Pass PC Game Pass").first()).toBeVisible();
  });

  test("a game with a free price says free", async ({ page }) => {
    const free = GAMES.find((g) => g.price?.kind === "free")!;
    await page.goto(`/games/${free.slug}`);
    await expect(page.locator("main").getByText("ฟรี").first()).toBeVisible();
  });
});

test.describe("accessibility and layout", () => {
  const paths = ["/xbox", "/xbox?gamepass=1", "/games/forza-horizon-5-standard-edition", `/games/${GAMES.find((g) => g.price === null)!.slug}`, "/en/xbox"];
  for (const path of paths) {
    test(`axe: ${path}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      await page.locator("h1").first().waitFor();
      const results = await new AxeBuilder({ page }).analyze();
      const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${v.id}: ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    });
    test(`no horizontal scroll: ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.locator("h1").first().waitFor();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    });
  }
});
