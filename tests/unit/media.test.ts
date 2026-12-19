import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMedia, mediaImage, mediaVideo, parseMedia, MAX_IMAGES, MAX_VIDEOS } from "../../scripts/lib/media.ts";

test("images must be on the store's own host", () => {
  assert.ok(mediaImage("steam", "https://shared.akamai.steamstatic.com/a.jpg"));
  assert.equal(mediaImage("steam", "https://evil.example/a.jpg"), null);
  assert.equal(mediaImage("steam", "http://shared.akamai.steamstatic.com/a.jpg"), null);
  assert.equal(mediaImage("nintendo", "https://shared.akamai.steamstatic.com/a.jpg"), null);
});

test("videos: store src on the store's host (mp4/webm/m3u8) or a YouTube id the page embeds", () => {
  assert.ok(mediaVideo("psstore", { src: "https://vulcan.dl.playstation.net/img/x.mp4" }));
  assert.ok(mediaVideo("msstore", { src: "https://cdn.trailers.xboxservices.com/a/manifest.m3u8" }));
  assert.equal(mediaVideo("psstore", { src: "https://example.com/x.mp4" }), null);
  assert.equal(mediaVideo("psstore", { src: "https://vulcan.dl.playstation.net/img/x.html" }), null);
  assert.equal(mediaVideo("nintendo", { youtubeId: "dQw4w9WgXcQ" })?.provider, "youtube");
  assert.equal(mediaVideo("nintendo", { youtubeId: "not an id" }), null);
  assert.equal(mediaVideo("nintendo", { youtubeId: "dQw4w9WgXcQ", poster: "https://evil.example/p.jpg" })?.poster, null);
});

test("buildMedia: videos first, caps, dedupe; empty -> null", () => {
  const imgs = Array.from({ length: 15 }, (_, i) => mediaImage("steam", `https://shared.akamai.steamstatic.com/${i % 12}.jpg`));
  const vids = Array.from({ length: 4 }, (_, i) => mediaVideo("psstore", { src: `https://vulcan.dl.playstation.net/${i}.mp4` }));
  const m = buildMedia("steam", "2026-12-19", vids, imgs)!;
  assert.equal(m.items.filter((i) => i.type === "video").length, MAX_VIDEOS);
  assert.equal(m.items.filter((i) => i.type === "image").length, MAX_IMAGES);
  assert.equal(m.items[0].type, "video");
  assert.equal(buildMedia("steam", "x", [null], [null]), null);
});

test("parseMedia drops anything off the allowlist", () => {
  const raw = { source: "steam", checkedAt: "x", items: [{ type: "image", url: "https://evil.example/a.jpg" }, { type: "image", url: "https://shared.akamai.steamstatic.com/a.jpg", thumb: null, width: null, height: null }] };
  assert.equal(parseMedia(raw)?.items.length, 1);
  assert.equal(parseMedia({ source: "bogus", items: [] }), null);
  assert.equal(parseMedia(null), null);
});
