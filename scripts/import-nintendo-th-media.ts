// Screenshots (and trailers, when the page embeds one) of Nintendo Thailand game pages -> src/data/nintendo-th/media.json.
// Run: npm run import:nintendo-th-media [-- --limit N] [-- --only slug,slug] [-- --out PATH]   (needs `npx playwright install chromium` once)
// Source: the detail page nintendo.com/th/games/detail.html?id=<nsuid> (the pageUrl in eshop-th/games.json). Its slider
// (`.detail-movie-slider`) lists the screenshots on img-eshop.cdn.nintendo.net. A YouTube id is kept ONLY when the slider itself
// embeds it - we never search YouTube. Nintendo's own games use bespoke pages (/th/games/switch2/<code>/): readSpecialPage(). Nothing found / page fails -> the old entry stays (keep rule, #83).
import { chromium, type Page, type Response } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bangkokDate, sleep, UA, DELAY_MS } from "./lib/eshop-th.ts";
import { buildMedia, mediaImage, mediaVideo, type MediaFile } from "./lib/media.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const GAMES_FILE = join(ROOT, "src", "data", "eshop-th", "games.json");
const OUT_FILE = join(ROOT, "src", "data", "nintendo-th", "media.json");

type Raw = { imgs: string[]; html: string };

/** `…/i/<hash>.jpg?w=832&h=468` -> `…/i/<hash>.jpg` (full size, as the lineup importer stores covers) and the page's own 234 px thumbnail. */
export function splitUrl(u: string): { url: string; thumb: string } {
  const base = u.split("?")[0];
  return { url: base, thumb: `${base}?w=234` };
}

/** YouTube ids that the slider markup itself embeds (iframe / data attributes). */
export function youtubeIds(html: string): string[] {
  return [...new Set([...html.matchAll(/(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=)|youtu\.be\/)([A-Za-z0-9_-]{11})/g)].map((m) => m[1]))];
}

/** Nintendo's own games link to a bespoke page (`/th/games/switch2/<code>/index.html`), not `detail.html?id=`. */
export const isSpecialPage = (pageUrl: string): boolean => /^https:\/\/www\.nintendo\.com\/th\/games\/(?!detail\.html)[^?#]+/.test(pageUrl);

const NOT_A_SCREENSHOT = /chara|title|logo|btn|button|copy|text|bg|thumb|map|frame|icon|nav|menu|banner|release|ogp|sns|badge|label|hero|intro/i;

/** Screenshot-like images of a special page: on the page's own folder, 16:10-ish landscape, >= 600 px wide, not title/character/UI art. */
export function pickSpecialImages(pageUrl: string, imgs: { src: string; w: number; h: number }[]): string[] {
  const dir = new URL(".", pageUrl).href;
  const out: string[] = [];
  for (const { src, w, h } of imgs) {
    let u: URL;
    try {
      u = new URL(src, pageUrl);
    } catch {
      continue;
    }
    u.search = "";
    u.hash = "";
    const file = u.pathname.split("/").pop() ?? "";
    if (!u.href.startsWith(dir) || !/\.(webp|jpe?g|png)$/i.test(file) || NOT_A_SCREENSHOT.test(file)) continue;
    if (w < 600 || h <= 0 || w / h < 1.2 || w / h > 1.9) continue;
    if (!out.includes(u.href)) out.push(u.href);
  }
  return out;
}

/** YouTube ids a special page lists itself: `data-id` attributes, embeds and its movie.json (`youtubeID`). */
export function specialYoutubeIds(html: string): string[] {
  const ids = [...html.matchAll(/data-id="([A-Za-z0-9_-]{11})"/g)].map((m) => m[1]);
  const json = [...html.matchAll(/"youtubeID"\s*:\s*"([A-Za-z0-9_-]{11})"/g)].map((m) => m[1]);
  return [...new Set([...ids, ...json, ...youtubeIds(html)])];
}

async function readSpecialPage(page: Page, pageUrl: string, checkedAt: string) {
  let html = "";
  let imgs: { src: string; w: number; h: number }[] = [];
  const base = new URL(".", pageUrl).href;
  // top page + its video sub page (when it exists); the pages fill their galleries with JS, so scroll to trigger lazy images
  for (const url of [pageUrl, `${base}video/index.html`]) {
    try {
      const jsonTexts: string[] = [];
      const onResp = async (r: Response) => {
        if (/\/movie\.json(\?|$)/.test(r.url())) jsonTexts.push(await r.text().catch(() => ""));
      };
      page.on("response", onResp);
      const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
      if (resp && resp.status() >= 400) {
        page.off("response", onResp);
        continue;
      }
      await page.waitForTimeout(4_000);
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 100));
        }
      });
      await page.waitForTimeout(1_000);
      page.off("response", onResp);
      const got = await page.evaluate(() => ({
        html: document.body.innerHTML,
        imgs: [...document.images].map((im) => ({ src: im.currentSrc || im.src, w: im.naturalWidth, h: im.naturalHeight })),
      }));
      html += got.html + jsonTexts.join("\n");
      if (url === pageUrl) imgs = got.imgs;
    } catch (e) {
      console.warn(`  ${url}: ${(e as Error).message}`);
    }
  }
  return buildMedia(
    "nintendo",
    checkedAt,
    specialYoutubeIds(html).map((youtubeId) => mediaVideo("nintendo", { youtubeId, poster: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` })),
    pickSpecialImages(pageUrl, imgs).map((u) => mediaImage("nintendo", u)),
  );
}

async function main() {
  const arg = (n: string) => {
    const i = process.argv.indexOf(n);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  const limit = arg("--limit") !== undefined ? Number(arg("--limit")) : Infinity;
  if (!(limit > 0)) throw new Error("--limit needs a positive number");
  const only = arg("--only")?.split(",").map((s) => s.trim()).filter(Boolean);
  const outFile = arg("--out") ?? OUT_FILE;
  const checkedAt = bangkokDate();

  let games = (JSON.parse(readFileSync(GAMES_FILE, "utf8")) as { slug: string; pageUrl?: string }[]).filter((g) => g.pageUrl);
  const missing: string[] = [];
  if (only) games = games.filter((g) => only.includes(g.slug));
  games = games.slice(0, limit);

  const media: MediaFile = existsSync(outFile) ? (JSON.parse(readFileSync(outFile, "utf8")) as MediaFile) : {};
  const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  let errors = 0;
  try {
    const page = await (await browser.newContext({ userAgent: UA, locale: "th-TH" })).newPage();
    for (const [i, g] of games.entries()) {
      try {
        await sleep(DELAY_MS);
        if (isSpecialPage(g.pageUrl!)) {
          const m = await readSpecialPage(page, g.pageUrl!, checkedAt);
          if (m) {
            media[g.slug] = m;
            console.log(`media ${g.slug} (special page): ${m.items.filter((x) => x.type === "image").length} images, ${m.items.filter((x) => x.type === "video").length} videos`);
          } else {
            if (!media[g.slug]) missing.push(g.slug);
            console.log(`media ${g.slug} (special page): none found${media[g.slug] ? " (old entry kept)" : ""}`);
          }
          continue;
        }
        await page.goto(g.pageUrl!, { waitUntil: "networkidle", timeout: 45_000 });
        await page.waitForSelector("li.detail-movie-slide", { state: "attached", timeout: 8_000 }).catch(() => {});
        const raw: Raw = await page.evaluate(() => {
          const slides = [...document.querySelectorAll("li.detail-movie-slide:not(.swiper-slide-duplicate)")];
          return {
            imgs: slides.flatMap((s) => [...s.querySelectorAll("img")].map((im) => im.currentSrc || im.src)),
            html: document.querySelector(".detail-movie-slider")?.outerHTML ?? "",
          };
        });
        const m = buildMedia(
          "nintendo",
          checkedAt,
          youtubeIds(raw.html).map((youtubeId) => mediaVideo("nintendo", { youtubeId, poster: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` })),
          raw.imgs.map((u) => {
            const { url, thumb } = splitUrl(u);
            return mediaImage("nintendo", url, thumb);
          }),
        );
        if (m) {
          media[g.slug] = m;
          console.log(`media ${g.slug}: ${m.items.filter((x) => x.type === "image").length} images, ${m.items.filter((x) => x.type === "video").length} videos | e.g. ${m.items[0].type === "image" ? m.items[0].url : m.items[0].youtubeId}`);
        } else console.log(`media ${g.slug}: none on the page${media[g.slug] ? " (old entry kept)" : ""}`);
      } catch (e) {
        errors++;
        console.warn(`error ${g.slug}: ${(e as Error).message} (old entry kept)`);
      }
      if ((i + 1) % 20 === 0) console.log(`  ${i + 1}/${games.length}`);
    }
  } finally {
    await browser.close();
  }
  if (missing.length) console.log(`First-party games still without media (${missing.length}): ${missing.join(", ")}`);
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify(media, null, 2) + "\n");
  console.log(`Wrote media for ${Object.keys(media).length} games to ${outFile} (errors: ${errors})`);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop()!)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
