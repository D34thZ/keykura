import { expect, test } from "@playwright/test";
import psGames from "../src/data/psstore-th/games.json";

// GoW Ragnarok goes on sale: expected prices come from the data, not hardcoded
const gowPrice = (psGames as { slug: string; editions: { price: { amount: number; regular: number | null } | null }[] }[]).find((g) => g.slug === "god-of-war-ragnarok")!.editions[0].price!;

test.describe("/playstation", () => {
  test("list loads with heading, source link and cards", async ({ page }) => {
    await page.goto("/playstation");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("เกม PS5 ในไทย");
    await expect(page.getByRole("status")).toHaveText("พบ 132 เกม");
    await expect(page.getByRole("link", { name: "PlayStation Thailand" })).toHaveAttribute("href", "https://www.playstation.com/th-th/ps5/games/");
  });

  test("thai=any filter shows at least one game", async ({ page }) => {
    await page.goto("/playstation?thai=any");
    const text = await page.getByRole("status").textContent();
    const n = Number(/\d+/.exec(text ?? "")?.[0]);
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThan(132);
  });

  test("God of War Ragnarok shows Thai version and unverified blocks", async ({ page }) => {
    await page.goto("/games/god-of-war-ragnarok");
    await expect(page.getByText("มีฉบับภาษาไทย").first()).toBeVisible();
    await expect(page.getByText("ยังไม่ยืนยัน").first()).toBeVisible();
    await expect(page.getByText("ชื่อสินค้าบน PlayStation Thailand ระบุว่าเป็นฉบับภาษาไทย")).toBeVisible();
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
    expect(ld.gamePlatform).toEqual(["PlayStation 5", "PlayStation 4"]);
  });

  test("Apex Legends PS5 page renders", async ({ page }) => {
    const res = await page.goto("/games/apex-legends-ps5");
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Apex");
  });

  test("no horizontal scroll on list and detail", async ({ page }) => {
    for (const url of ["/playstation", "/games/god-of-war-ragnarok"]) {
      await page.goto(url);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });

  test("accent is PlayStation blue on the primary button, header stays red", async ({ page }) => {
    await page.goto("/playstation?q=zzzzzz-no-match");
    const btn = page.getByRole("button", { name: "ล้างตัวกรอง" });
    await expect(btn).toHaveCSS("background-color", "rgb(0, 112, 209)");
    const accent = await page.locator('[data-platform="playstation"]').evaluate((el) => getComputedStyle(el).getPropertyValue("--accent").trim());
    expect(accent).toBe("#0070d1");
    const headerAccent = await page.locator("header").first().evaluate((el) => getComputedStyle(el).getPropertyValue("--accent").trim());
    expect(headerAccent).not.toBe("#0070d1");
  });
});

// --- PS5 prices in THB (PS Store TH) + Sony Store disc prices (issue #47) ---
import games from "../src/data/psstore-th/games.json";

type Rec = { slug: string; status: string; editions: { price: { kind: string; regular: number | null } | null; psPlus: string[] }[] };
const STORE = games as unknown as Rec[];
const main = (r: Rec) => (r.status === "ok" ? r.editions[0]?.price ?? null : null);

test.describe("/playstation prices", () => {
  test("sale=1 count matches the JSON", async ({ page }) => {
    const n = STORE.filter((r) => { const p = main(r); return p?.kind === "paid" && p.regular != null; }).length;
    await page.goto("/playstation?sale=1");
    await expect(page.getByRole("status")).toHaveText(`พบ ${n} เกม`);
  });

  test("sort=price puts a free game first", async ({ page }) => {
    await page.goto("/playstation?sort=price");
    await expect(page.getByRole("status")).toHaveText("พบ 132 เกม");
    await expect(page.locator("ul li").filter({ has: page.locator("h2") }).first()).toContainText("เล่นฟรี");
  });

  test("psplus=1 shows only cards with a PS Plus badge", async ({ page }) => {
    const n = STORE.filter((r) => r.status === "ok" && r.editions[0]?.price && r.editions[0].psPlus.length).length;
    await page.goto("/playstation?psplus=1");
    await expect(page.getByRole("status")).toHaveText(`พบ ${n} เกม`);
    const cards = page.locator("li:has(h2)");
    expect(await cards.count()).toBe(n);
    expect(await cards.filter({ hasText: "PS Plus" }).count()).toBe(n);
  });

  test("God of War Ragnarok: store price, PS Plus and Sony Store disc block", async ({ page }) => {
    await page.goto("/games/god-of-war-ragnarok");
    await expect(page.getByRole("heading", { name: "ราคา PlayStation Store ไทย" })).toBeVisible();
    await expect(page.getByText(`฿${gowPrice.amount.toLocaleString("en-US")}`).first()).toBeVisible();
    await expect(page.getByText("รวมใน PS Plus Extra")).toBeVisible();
    await expect(page.getByRole("heading", { name: "ราคาแผ่นจาก Sony Store ไทย" })).toBeVisible();
    await expect(page.getByText("ECAS-00026E").first()).toBeVisible();
    await expect(page.getByText("ราคาเวอร์ชันดาวน์โหลด")).toBeVisible();
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
    expect(ld.offers).toMatchObject({ priceCurrency: "THB", price: gowPrice.amount });
  });

  test("God of War Ragnarok in English", async ({ page }) => {
    await page.goto("/en/games/god-of-war-ragnarok");
    await expect(page.getByRole("heading", { name: "PlayStation Store Thailand price" })).toBeVisible();
    await expect(page.getByText("Included in PS Plus Extra")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Disc price from Sony Store Thailand" })).toBeVisible();
    await expect(page.getByText("ECAS-00026E").first()).toBeVisible();
  });

  test("Destiny 2 (ambiguous match) shows unconfirmed, no offers", async ({ page }) => {
    await page.goto("/games/destiny-2");
    await expect(page.getByText("ยังไม่ยืนยัน").first()).toBeVisible();
    await expect(page.getByText("ราคา: ยังไม่ยืนยัน")).toBeVisible();
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
    expect(ld.offers).toBeUndefined();
  });

  test("/about lists the new sources", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByRole("link", { name: "PlayStation Store ไทย – ราคาเกม PS5" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Sony Store ไทย – ราคาแผ่น" })).toBeVisible();
  });
});
