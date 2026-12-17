import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Permanent accessibility gate (AGENTS.md rule 5): no serious/critical axe violations on the representative
// pages, on all 5 screen sizes. Same page list as `npm run audit`.
const PAGES = [
  "/",
  "/en",
  "/games",
  "/switch2",
  "/switch2?sale=1",
  "/games?sale=1",
  "/games?platform=ps5",
  "/xbox",
  "/games?platform=xbox",
  "/games/forza-horizon-5-standard-edition",
  "/games/mario-kart-world",
  "/games/god-of-war-ragnarok",
  "/games/red-dead-redemption-2",
  "/games/tamagotchi-plaza-nintendo-switch-2-edition",
  "/games/peak-pc",
  "/editions",
  "/playstation",
  "/pc",
  "/compare",
  "/about",
  "/this-page-does-not-exist",
];

for (const path of PAGES) {
  test(`a11y (axe): ${path}`, async ({ page }) => {
    // reveal/transition animations make axe sample half-faded colours; reduced motion = final state, deterministic
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await page.locator("h1").first().waitFor();
    const results = await new AxeBuilder({ page }).analyze();
    const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(
      bad.map((v) => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`),
    ).toEqual([]);
  });
}
