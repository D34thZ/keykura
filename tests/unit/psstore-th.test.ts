import assert from "node:assert/strict";
import { test } from "node:test";
import { conceptMediaFromNextData, coverOf, mediaOf, type GqlProduct } from "../../scripts/lib/psstore-th.ts";

const IMG = "https://image.api.playstation.com/vulcan/ap/rnd/202608/0109/";
const media = [
  { role: "GAMEHUB_COVER_ART", type: "IMAGE", url: `${IMG}cover.jpg` },
  { role: "SCREENSHOT", type: "IMAGE", url: `${IMG}s1.jpg` },
  { role: "SCREENSHOT", type: "IMAGE", url: `${IMG}s2.jpg` },
];
const nextData = (cache: object | null, name = "media-carousel") =>
  JSON.stringify({
    props: { pageProps: { batarangs: { [name]: { text: cache ? `<script id="env:x" type="application/json">${JSON.stringify({ cache })}</script>` : "" } } } },
  });

test("concept media: read from the media-carousel cache of the page", () => {
  assert.deepEqual(conceptMediaFromNextData(nextData({ "Concept:1": { media } }), "1"), media);
});

test("concept media: background-image batarang is a second source", () => {
  assert.deepEqual(conceptMediaFromNextData(nextData({ "Concept:1": { media } }, "background-image"), "1"), media);
});

test("concept media: null when the page has none, another concept, or broken JSON", () => {
  assert.equal(conceptMediaFromNextData(nextData({ "Concept:1": { media: [] } }), "1"), null);
  assert.equal(conceptMediaFromNextData(nextData({ "Concept:2": { media } }), "1"), null);
  assert.equal(conceptMediaFromNextData(nextData(null), "1"), null);
  assert.equal(conceptMediaFromNextData("not json", "1"), null);
});

test("fallback product: without media there is no cover; with concept media cover and gallery appear", () => {
  const bare: GqlProduct = { id: "EP-PPSA01_00-X", platforms: ["PS5"] };
  assert.equal(coverOf(bare), null);
  assert.equal(mediaOf([bare], bare, "2026-12-19"), null);
  const withMedia: GqlProduct = { ...bare, media };
  assert.equal(coverOf(withMedia)?.url, `${IMG}cover.jpg`);
  assert.equal(mediaOf([withMedia], withMedia, "2026-12-19")?.items.length, 2);
});
