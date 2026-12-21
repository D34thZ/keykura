import { expect, test } from "@playwright/test";
import editions from "../src/data/nintendo-th/switch2-editions.json";
import games from "../src/data/nintendo-th/switch2-games.json";

// Sanity checks on the imported Nintendo TH lists (no browser needed).
for (const [name, records] of [["games", games], ["editions", editions]] as const) {
  test.describe(`nintendo-th ${name} data`, () => {
    test("is not empty and has no duplicate slugs or titles", () => {
      expect(records.length).toBeGreaterThan(0);
      expect(new Set(records.map((r) => r.slug)).size).toBe(records.length);
      expect(new Set(records.map((r) => r.title)).size).toBe(records.length);
    });

    test("every record has a source, formats, date and no unverified extras", () => {
      for (const r of records) {
        expect(r.sourceUrl, r.slug).toMatch(/^https:\/\/www\.nintendo\.com\/th\//);
        expect(r.formats.length, r.slug).toBeGreaterThan(0);
        for (const f of r.formats) expect(["cartridge", "digital"], r.slug).toContain(f);
        expect(r.releaseDateTh, r.slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(r.checkedAt, r.slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(r.title.trim(), r.slug).not.toBe("");
        expect(typeof r.bundle, r.slug).toBe("boolean");
        // `listing` = keep-approved-games bookkeeping (#83), not a game fact
        expect(Object.keys(r).filter((k) => k !== "listing").sort(), r.slug).toEqual(
          ["bundle", "checkedAt", "formats", "image", "publisher", "releaseDateTh", "slug", "sourceUrl", "title"],
        );
      }
    });
  });
}
