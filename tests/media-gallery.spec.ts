import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { ALL_IMAGE_HOSTS } from "../src/lib/cover";

// Screenshot/trailer gallery (issue #89). The real media.json files are not on every branch, so `npm run check` builds with
// MEDIA_FIXTURE=1: scripts/build-media.ts then also merges tests/fixtures/media.json (mario-kart-world: YouTube trailer + 5 images,
// elden-ring: Steam HLS trailer + 3 images, ace-combat-8-wings-of-theve: PS Store mp4 + 3 images). Against a build without the
// fixture the media tests skip themselves; the "no media -> no block" test always runs.
// Store/YouTube hosts are stubbed here: no test touches the network.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function stub(page: Page) {
  await page.route(/^https:\/\//, (route) => {
    const u = new URL(route.request().url());
    if (ALL_IMAGE_HOSTS.includes(u.hostname) || u.hostname === "i.ytimg.com") return route.fulfill({ contentType: "image/png", body: PNG });
    return route.fulfill({ status: 204, body: "" }); // youtube iframe, videos ...
  });
}

// Real data now has media for mario-kart-world too: only run these tests when the build used the fixture
// (fixture files are named fixtureNN.jpg), otherwise counts/IDs would not match.
async function hasFixture(page: Page) {
  const res = await page.request.get("/media/mario-kart-world.json");
  return res.status() === 200 && (await res.text()).includes("fixture");
}

async function open(page: Page, path: string) {
  test.skip(!(await hasFixture(page)), "build has no MEDIA_FIXTURE media");
  await stub(page);
  await page.goto(path, { waitUntil: "domcontentloaded" });
  const g = page.locator('[data-media-gallery="ready"]');
  await g.scrollIntoViewIfNeeded();
  await expect(g).toBeVisible();
  return g;
}

test("slider: arrows, counter, keyboard, thumbnails", async ({ page }) => {
  const g = await open(page, "/games/mario-kart-world");
  const counter = g.locator("[data-counter]");
  await expect(counter).toHaveText("1 / 6");
  await expect(g.locator("h2")).toHaveText("ภาพและวิดีโอเกม");
  const prev = g.getByRole("button", { name: "ก่อนหน้า" });
  const next = g.getByRole("button", { name: "ถัดไป" });
  await expect(prev).toHaveAttribute("aria-disabled", "true");
  for (const b of [prev, next]) {
    const box = (await b.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await next.click();
  await expect(counter).toHaveText("2 / 6");
  await g.getByRole("list", { name: "แกลเลอรีภาพและวิดีโอ" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(counter).toHaveText("3 / 6");
  await page.keyboard.press("ArrowLeft");
  await expect(counter).toHaveText("2 / 6");
  await g.getByRole("button", { name: "ภาพที่ 5", exact: true }).click();
  await expect(counter).toHaveText("5 / 6");
  await g.getByRole("button", { name: "ภาพที่ 5", exact: true }).click(); // thumbnails: index 5 (1 video + 5 images)
  await expect(g.getByRole("button", { name: "ถัดไป" })).toBeVisible();
  // the credit is on show
  await expect(g.locator("p", { hasText: "ภาพ/วิดีโอ: Nintendo" })).toBeVisible();
});

test("slider: at the end the next arrow is aria-disabled but keeps focus", async ({ page }) => {
  const g = await open(page, "/games/mario-kart-world");
  const next = g.getByRole("button", { name: "ถัดไป" });
  await next.focus();
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Enter");
    await expect(g.locator("[data-counter]")).toHaveText(`${i + 2} / 6`);
  }
  await expect(next).toHaveAttribute("aria-disabled", "true");
  await expect(next).toBeFocused();
});

test("video is a facade: no <video>/iframe until play, then one youtube-nocookie iframe", async ({ page }) => {
  const g = await open(page, "/games/mario-kart-world");
  await expect(g.locator("video, iframe")).toHaveCount(0);
  await expect(page.locator("iframe")).toHaveCount(0);
  await g.getByRole("button", { name: /^เล่นวิดีโอ/ }).click();
  const frame = g.locator("iframe");
  await expect(frame).toHaveCount(1);
  expect(await frame.getAttribute("src")).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}/);
  // moving to another slide stops (removes) the player
  await g.getByRole("button", { name: "ถัดไป" }).click();
  await expect(g.locator("iframe")).toHaveCount(0);
});

test("store mp4 video: <video> only after play", async ({ page }) => {
  const g = await open(page, "/games/ace-combat-8-wings-of-theve");
  await page.route(/\.mp4$/, () => {}); // keep the request pending: the <video> stays in the DOM (a failed video is removed on purpose)
  await expect(g.locator("video")).toHaveCount(0);
  await g.getByRole("button", { name: /^เล่นวิดีโอ/ }).click();
  const v = g.locator("video");
  await expect(v).toHaveCount(1);
  await expect(v).toHaveAttribute("preload", "none");
  await expect(v).toHaveAttribute("controls", "");
});

// hls.js (light) is a lazy chunk: identified by a string only the HLS parser contains.
const HLS_MARK = "EXT-X-STREAM-INF";
function watchHls(page: Page) {
  const hits: string[] = [];
  page.on("response", async (r) => {
    if (!/javascript/.test(r.headers()["content-type"] ?? "")) return;
    if ((await r.text().catch(() => "")).includes(HLS_MARK)) hits.push(r.url());
  });
  return hits;
}

test("HLS trailer is shown everywhere; hls.js is not loaded before play (home, lists, game pages)", async ({ page }) => {
  const hits = watchHls(page);
  for (const path of ["/", "/switch2", "/games", "/pc", "/xbox", "/games/mario-kart-world", "/games/ace-combat-8-wings-of-theve"]) await page.goto(path, { waitUntil: "load" });
  const g = await open(page, "/games/elden-ring");
  await expect(g.locator("[data-counter]")).toHaveText("1 / 4"); // HLS clip + 3 images: no longer skipped
  await expect(g.locator("video")).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(hits).toEqual([]);
});

test("HLS trailer: play loads hls.js and attaches a blob/MediaSource <video>; leaving the slide destroys it", async ({ page }) => {
  const hits = watchHls(page);
  // newer Chrome plays HLS natively (then hls.js is rightly not used): pretend it does not, like Chrome <142 / Firefox
  await page.addInitScript(() => {
    const can = HTMLMediaElement.prototype.canPlayType;
    HTMLMediaElement.prototype.canPlayType = function (t: string) { return /mpegurl/i.test(t) ? "" : can.call(this, t); };
  });
  const g = await open(page, "/games/elden-ring");
  let manifest = 0;
  await page.route(/\.m3u8/, () => { manifest++; }); // never answered: the player stays attached
  await g.getByRole("button", { name: /^เล่นวิดีโอ/ }).click();
  const v = g.locator("video");
  await expect(v).toHaveCount(1);
  await expect(v).toHaveAttribute("src", /^blob:/);
  // both are observed asynchronously (response body is read after the event; hls.js requests the manifest after attachMedia): poll, don't read once
  await expect.poll(() => hits.length).toBe(1);
  await expect.poll(() => manifest).toBeGreaterThan(0);
  await g.getByRole("button", { name: "ถัดไป" }).click();
  await expect(g.locator("video")).toHaveCount(0);
});

test("HLS trailer that cannot be played is hidden", async ({ page }) => {
  await page.addInitScript(() => {
    const can = HTMLMediaElement.prototype.canPlayType;
    HTMLMediaElement.prototype.canPlayType = function (t: string) { return /mpegurl/i.test(t) ? "" : can.call(this, t); };
  });
  const g = await open(page, "/games/elden-ring");
  await page.route(/\.m3u8/, (r) => r.fulfill({ status: 404, body: "" }));
  await g.getByRole("button", { name: /^เล่นวิดีโอ/ }).click();
  await expect(g.locator("[data-counter]")).toHaveText("1 / 3");
  await expect(g.locator("video")).toHaveCount(0);
});

test("image dialog opens with Esc / button to close and gives focus back", async ({ page }) => {
  const g = await open(page, "/games/mario-kart-world");
  await g.getByRole("button", { name: "ถัดไป" }).click();
  const opener = g.getByRole("button", { name: "ขยายภาพ" }).first();
  await opener.click();
  const dlg = page.locator("dialog");
  await expect(dlg).toBeVisible();
  await expect(dlg.locator("img")).toHaveAttribute("alt", /^ภาพตัวอย่างเกม .+ \(1\)$/);
  await page.keyboard.press("Escape");
  await expect(dlg).toBeHidden();
  await expect(opener).toBeFocused();
  await opener.click();
  await dlg.getByRole("button", { name: "ปิด" }).click();
  await expect(dlg).toBeHidden();
});

test("images: lazy, async, no-referrer, alt text, 16:9 box reserved", async ({ page }) => {
  const g = await open(page, "/games/mario-kart-world");
  const imgs = await g.locator('ul li[aria-roledescription=slide] img:not([alt=""])').evaluateAll((els) =>
    els.map((e) => ({ l: e.getAttribute("loading"), d: e.getAttribute("decoding"), r: e.getAttribute("referrerpolicy"), alt: e.getAttribute("alt"), ratio: e.parentElement!.parentElement!.getBoundingClientRect() })),
  );
  expect(imgs.length).toBe(5);
  for (const i of imgs) {
    expect([i.l, i.d, i.r]).toEqual(["lazy", "async", "no-referrer"]);
    expect(i.alt).toMatch(/^ภาพตัวอย่างเกม .+ \(\d\)$/);
    expect(Math.abs(i.ratio.width / i.ratio.height - 16 / 9)).toBeLessThan(0.02);
  }
});

test("a broken image is hidden (no broken-image icon)", async ({ page }) => {
  test.skip(!(await hasFixture(page)), "build has no MEDIA_FIXTURE media");
  await stub(page);
  await page.route(/^https:\/\/img-eshop\.cdn\.nintendo\.net\/i\/fixture02\.jpg$/, (r) => r.abort()); // later routes win
  await page.goto("/games/mario-kart-world", { waitUntil: "domcontentloaded" });
  const g = page.locator('[data-media-gallery="ready"]');
  await g.getByRole("button", { name: "ถัดไป" }).click(); // the 2nd image loads lazily once it is scrolled near
  await expect(g.locator("[data-counter]")).toHaveText(/ \/ 5$/);
  await expect(g.locator('img[src$="fixture02.jpg"]')).toHaveCount(0);
});

test("English page + a11y + no horizontal scroll", async ({ page }) => {
  const g = await open(page, "/en/games/mario-kart-world");
  await expect(g.locator("h2")).toHaveText("Screenshots & trailers");
  await expect(g.getByRole("button", { name: "Next" })).toBeVisible();
  const ax = await new AxeBuilder({ page }).include("[data-media-gallery]").analyze();
  expect(ax.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual([]);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
});

test("games without media have no gallery block; list pages never fetch media", async ({ page }) => {
  const reqs: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/media/")) reqs.push(r.url()); });
  for (const path of ["/switch2", "/games", "/pc", "/playstation", "/xbox"]) await page.goto(path, { waitUntil: "load" });
  expect(reqs).toEqual([]);
  // hogwarts-legacy is not in the fixture; if real data ever gets media for it, this still holds for a slug that has none
  const slugs = (await (await page.request.get("/media/hogwarts-legacy.json")).status()) === 404 ? ["hogwarts-legacy"] : [];
  for (const s of slugs) {
    await page.goto(`/games/${s}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator("[data-media-gallery]")).toHaveCount(0);
  }
});
