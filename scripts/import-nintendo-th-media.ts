// Screenshots (and trailers, when the page embeds one) of Nintendo Thailand game pages -> src/data/nintendo-th/media.json.
// Run: npm run import:nintendo-th-media [-- --limit N] [-- --only slug,slug] [-- --out PATH]   (needs `npx playwright install chromium` once)
// Source: the detail page nintendo.com/th/games/detail.html?id=<nsuid> (the pageUrl in eshop-th/games.json). Its slider
// (`.detail-movie-slider`) lists the screenshots on img-eshop.cdn.nintendo.net. A YouTube id is kept ONLY when the slider itself
// embeds it - we never search YouTube. Nothing found / page fails -> the old entry stays (keep rule, #83).
import { chromium } from "@playwright/test";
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
