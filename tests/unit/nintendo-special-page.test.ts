import { test } from "node:test";
import assert from "node:assert/strict";
import { isSpecialPage, pickSpecialImages, specialYoutubeIds } from "../../scripts/import-nintendo-th-media.ts";
import { mediaImage } from "../../scripts/lib/media.ts";

const PAGE = "https://www.nintendo.com/th/games/switch2/aaaaa/index.html";

test("special page vs detail page", () => {
  assert.equal(isSpecialPage(PAGE), true);
  assert.equal(isSpecialPage("https://www.nintendo.com/th/games/detail.html?id=70010000108834"), false);
});

test("pickSpecialImages keeps screenshot-like art on the page's own folder only", () => {
  const base = "https://www.nintendo.com/th/games/switch2/aaaaa/assets/img/top/";
  const got = pickSpecialImages(PAGE, [
    { src: base + "world_pic_01.webp?x=1", w: 1064, h: 780 },
    { src: base + "world_pic_01.webp", w: 1064, h: 780 }, // dupe
    { src: base + "lead_chara_01.webp", w: 1756, h: 1681 }, // character art
    { src: base + "lead_title.webp", w: 1874, h: 750 }, // title
    { src: base + "tiny.webp", w: 300, h: 200 }, // too small
    { src: "https://evil.example/th/games/switch2/aaaaa/x.webp", w: 1000, h: 700 },
    { src: "https://www.nintendo.com/th/games/switch2/other/x.webp", w: 1000, h: 700 },
  ]);
  assert.deepEqual(got, [base + "world_pic_01.webp"]);
});

test("specialYoutubeIds reads data-id, movie.json and embeds", () => {
  const html = `<a data-id="8nX7R2DI_tE"></a>[{"youtubeID":"g8_OBWs5YCQ"}]<iframe src="https://www.youtube.com/embed/8nX7R2DI_tE"></iframe>`;
  assert.deepEqual(specialYoutubeIds(html), ["8nX7R2DI_tE", "g8_OBWs5YCQ"]);
});

test("nintendo.com images only under /th/games/", () => {
  assert.ok(mediaImage("nintendo", "https://www.nintendo.com/th/games/switch2/aaaaa/a.webp"));
  assert.equal(mediaImage("nintendo", "https://www.nintendo.com/us/a.webp"), null);
  assert.equal(mediaImage("steam", "https://www.nintendo.com/th/games/a.webp"), null);
});
