import { expect, test } from "@playwright/test";
import prices from "../src/data/upgrade-prices.json";
import editions from "../src/data/nintendo-th/switch2-editions.json";

// Sanity checks on the imported upgrade prices (no browser needed).
const bySlug = new Map(prices.map((p) => [p.editionSlug, p]));
const bySource = (t: string) => prices.find((p) => p.sourceTitle === t);

test.describe("upgrade-prices data", () => {
  test("every record points at a real edition, once, with a source", () => {
    expect(prices.length).toBeGreaterThan(50);
    expect(bySlug.size).toBe(prices.length);
    const slugs = new Set(editions.map((e) => e.slug));
    for (const p of prices) {
      expect(slugs.has(p.editionSlug), p.editionSlug).toBe(true);
      expect(p.sourceUrl).toMatch(/^https:\/\/nintendoeverything\.com\//);
      expect(p.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(p.sourceTitle.trim()).not.toBe("");
      if (p.upgrade.kind === "paid") {
        expect(p.upgrade.currency).toBe("USD");
        expect(p.upgrade.amount).toBeGreaterThan(0);
        expect(p.upgrade.amount).toBeLessThan(100);
      }
    }
  });

  test("known values from the source", () => {
    const paid = (t: string) => bySource(t)?.upgrade;
    expect(paid("Super Mario Bros. Wonder")).toEqual({ kind: "paid", amount: 19.99, currency: "USD" });
    expect(paid("Pokemon Legends: Z-A")).toEqual({ kind: "paid", amount: 9.99, currency: "USD" });
    expect(paid("Xenoblade Chronicles X: Definitive Edition")).toEqual({ kind: "paid", amount: 4.99, currency: "USD" });
    expect(paid("Red Dead Redemption")).toEqual({ kind: "free" });
    expect(paid("Hollow Knight")).toEqual({ kind: "free" });
    expect(bySource("Kirby and the Forgotten Land – Nintendo Switch 2 Edition + Star-Crossed World")?.upgrade)
      .toEqual({ kind: "paid", amount: 19.99, currency: "USD" });
  });

  test("both Zelda packs are $9.99 and free with NSO + Expansion Pack", () => {
    const zelda = prices.filter((p) => p.editionSlug.startsWith("the-legend-of-zelda-"));
    expect(zelda.length).toBe(2);
    for (const z of zelda) {
      expect(z.upgrade).toEqual({ kind: "paid", amount: 9.99, currency: "USD" });
      expect(z.freeWith).toBe("Nintendo Switch Online + Expansion Pack");
    }
  });
});
