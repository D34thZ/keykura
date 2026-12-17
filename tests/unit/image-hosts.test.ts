import assert from "node:assert/strict";
import { test } from "node:test";
import { ALL_IMAGE_HOSTS, imageFromUrl, isAllowedImageUrl, makeImage, parseImage } from "../../scripts/lib/image-hosts.ts";

test("only https on the store's own domain is accepted", () => {
  assert.ok(isAllowedImageUrl("https://img-eshop.cdn.nintendo.net/i/abc.jpg", "nintendo"));
  assert.ok(isAllowedImageUrl("https://image.api.playstation.com/vulcan/ap/rnd/1.png", "psstore"));
  assert.ok(isAllowedImageUrl("https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/570/header.jpg?t=1", "steam"));
  assert.ok(isAllowedImageUrl("https://store-images.s-microsoft.com/image/apps.1.2", "msstore"));
});

test("rejects http, other domains, look-alike hosts, credentials, ports and non-strings", () => {
  assert.equal(isAllowedImageUrl("http://img-eshop.cdn.nintendo.net/i/a.jpg", "nintendo"), false);
  assert.equal(isAllowedImageUrl("https://evil.example/i/a.jpg", "nintendo"), false);
  assert.equal(isAllowedImageUrl("https://img-eshop.cdn.nintendo.net.evil.example/a.jpg", "nintendo"), false);
  assert.equal(isAllowedImageUrl("https://evil.example/?https://img-eshop.cdn.nintendo.net/a.jpg", "nintendo"), false);
  assert.equal(isAllowedImageUrl("https://user:pw@img-eshop.cdn.nintendo.net/a.jpg", "nintendo"), false);
  assert.equal(isAllowedImageUrl("https://img-eshop.cdn.nintendo.net:8443/a.jpg", "nintendo"), false);
  assert.equal(isAllowedImageUrl("https://img-eshop.cdn.nintendo.net/a.jpg", "steam"), false); // wrong store for this source
  assert.equal(isAllowedImageUrl(null, "steam"), false);
  assert.equal(isAllowedImageUrl("not a url", "steam"), false);
});

test("makeImage keeps sizes only when they are positive numbers", () => {
  assert.deepEqual(makeImage("msstore", "https://store-images.s-microsoft.com/image/x", 1440, 2160), {
    url: "https://store-images.s-microsoft.com/image/x", width: 1440, height: 2160, source: "msstore",
  });
  assert.deepEqual(makeImage("steam", "https://shared.akamai.steamstatic.com/a.jpg", NaN, 0), {
    url: "https://shared.akamai.steamstatic.com/a.jpg", width: null, height: null, source: "steam",
  });
  assert.equal(makeImage("steam", "https://example.com/a.jpg"), null);
});

test("parseImage / imageFromUrl re-check data read from JSON", () => {
  assert.equal(parseImage(undefined), null);
  assert.equal(parseImage({ url: "https://evil.example/a.jpg", source: "steam" }), null);
  assert.equal(parseImage({ url: "https://store-images.s-microsoft.com/image/x", source: "bogus" }), null);
  assert.equal(imageFromUrl("https://image.api.playstation.com/a.png")?.source, "psstore");
  assert.equal(imageFromUrl("https://evil.example/a.png"), null);
  assert.ok(ALL_IMAGE_HOSTS.includes("img-eshop.cdn.nintendo.net"));
});
