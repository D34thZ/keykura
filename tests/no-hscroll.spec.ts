import { expect, test } from "@playwright/test";
import { CATALOG, gameHref } from "../src/lib/catalog";

// No game page may scroll sideways on a 390px phone (AGENTS.md rule 3). Phone project only.
// To stay fast we check the 20 pages with the longest titles + 60 pseudo-random others (fixed seed, so it is
// reproducible; the pick rotates only when the catalog changes), one page navigated slug by slug.
const byLength = [...CATALOG].sort((a, b) => b.title.length - a.title.length || a.slug.localeCompare(b.slug));
const longest = byLength.slice(0, 20);
const rest = byLength.slice(20);
let seed = 65;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const sampled = rest
  .map((e) => ({ e, k: rnd() }))
  .sort((a, b) => a.k - b.k)
  .slice(0, 60)
  .map((x) => x.e);
const SLUGS = [...new Set([...longest, ...sampled, ...["tamagotchi-plaza-nintendo-switch-2-edition", "peak-pc", "beamng-drive", "denshattack-ps5"].flatMap((s) => CATALOG.filter((e) => e.slug === s))].map((e) => e.slug))];

test("no horizontal scroll on game pages (phone)", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "phone-only check");
  test.setTimeout(240_000);
  const bad: string[] = [];
  for (const lang of ["", "/en"]) {
    for (const slug of SLUGS) {
      await page.goto(`${lang}${gameHref(slug)}`, { waitUntil: "domcontentloaded" });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (over > 0) bad.push(`${lang}${gameHref(slug)} +${over}px`);
    }
  }
  expect(bad).toEqual([]);
});
