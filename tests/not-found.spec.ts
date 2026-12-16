import { expect, test } from "@playwright/test";

// A 404 must be a real 404 *and* real HTML (h1 in the document, not only in the RSC payload / an
// `__next_error__` shell), in the language of the URL. It must also survive a browser's RSC prefetch first:
// that request used to poison the next plain GET with a 500 on the Cloudflare (OpenNext) preview.
const CASES = [
  { path: "/games/xxx", lang: "th", h1: "ไม่พบหน้านี้" },
  { path: "/en/games/xxx", lang: "en", h1: "Page not found" },
  { path: "/no-such-page", lang: "th", h1: "ไม่พบหน้านี้" },
  { path: "/en/no-such-page", lang: "en", h1: "Page not found" },
] as const;

for (const c of CASES) {
  test.describe(`404 ${c.path}`, () => {
    async function expectFullHtml404(res: { status(): number; text(): Promise<string> }) {
      expect(res.status()).toBe(404);
      const html = await res.text();
      expect(html).not.toContain('id="__next_error__"');
      expect(html).toMatch(new RegExp(`<h1[^>]*>${c.h1}</h1>`));
      expect(html).toContain("<footer");
    }

    test("plain GET: 404 + full HTML in the right language", async ({ request }) => {
      await expectFullHtml404(await request.get(c.path));
    });

    test("still 404 + full HTML after an RSC prefetch of the same path", async ({ request }) => {
      const rsc = await request.get(`${c.path}?_rsc=abc12`, { headers: { RSC: "1", "Next-Router-Prefetch": "1" } });
      expect(rsc.status()).toBe(404);
      await expectFullHtml404(await request.get(c.path));
      await expectFullHtml404(await request.get(c.path));
    });

    test("browser shows the not-found heading", async ({ page }) => {
      const res = await page.goto(c.path);
      expect(res!.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(c.h1);
      await expect(page.locator("html")).toHaveAttribute("lang", c.lang); // set on hydration for /en (see HtmlLang)
    });
  });
}
