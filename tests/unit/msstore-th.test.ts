import assert from "node:assert/strict";
import { test } from "node:test";
import {
  adultReason, gamePassNames, isFirstParty, meetsRating, notGameReason, preloadedState, priceOf, ratingOf, saleEnd, slugFromUrl, thaiOf, uniqueSlug,
} from "../../scripts/lib/msstore-th.ts";

test("price: normal price for everybody, Game Pass member offers ignored", () => {
  const { price } = priceOf({
    preferredSkuId: "0010",
    specificPrices: {
      purchaseable: [
        { skuId: "0010", eligibilityInfo: { eligibility: "None" }, listPrice: 839.6, msrp: 2099, discountPercentage: 60, endDateUtc: "01/07/2027 09:59:59", currency: "THB" },
        { skuId: "0010", eligibilityInfo: { eligibility: "Remediation", type: "GamePass" }, listPrice: 1679.2, msrp: 2099, discountPercentage: 20, currency: "THB" },
      ],
    },
  });
  assert.deepEqual(price, { kind: "paid", amount: 839.6, regular: 2099, discountPercent: 60, saleEndsAt: "2027-01-07T09:59:59Z" });
});

test("price: only member offers or other currency -> null (never guessed), 0 -> free", () => {
  assert.equal(priceOf({ specificPrices: { purchaseable: [{ eligibilityInfo: { eligibility: "Remediation" }, listPrice: 5, currency: "THB" }] } }).price, null);
  assert.equal(priceOf({ specificPrices: { purchaseable: [{ listPrice: 5, currency: "USD" }] } }).price, null);
  assert.deepEqual(priceOf({ specificPrices: { purchaseable: [{ listPrice: 0, msrp: 0, currency: "THB" }] } }).price, { kind: "free" });
  assert.equal(priceOf({}).price, null);
});

test("thai: no table = unknown, table without th-TH = false", () => {
  assert.deepEqual(thaiOf({}), { interface: null, audio: null, subtitles: null, languagesRaw: null });
  const en = { "en-US": { isInterfaceSupported: true, languageDisplayName: "English" } };
  assert.deepEqual(thaiOf({ languagesSupported: en }), { interface: false, audio: false, subtitles: false, languagesRaw: "English" });
  const th = { ...en, "th-TH": { isInterfaceSupported: true, areSubtitlesSupported: true, languageDisplayName: "ไทย" } };
  assert.deepEqual(thaiOf({ languagesSupported: th }), { interface: true, audio: false, subtitles: true, languagesRaw: "English, ไทย" });
});

test("type, adult and first-party filters", () => {
  assert.equal(notGameReason({ productKind: "Game", title: "Forza Horizon 5" }), null);
  assert.ok(notGameReason({ productKind: "Durable", title: "Map Pack" }));
  assert.ok(notGameReason({ productKind: "Game", title: "Some Game Demo" }));
  assert.ok(notGameReason({ productKind: "Game", title: "X", isBundle: true }));
  assert.equal(adultReason({ contentRating: { boardName: "IARC", rating: "18+", descriptors: ["มีเนื้อรุนแรงสุดโต่ง"] } }), null);
  assert.ok(adultReason({ contentRating: { boardName: "ESRB", rating: "AO" } }));
  assert.ok(adultReason({ contentRating: { rating: "18+", descriptors: ["Sexual Content"] } }));
  assert.equal(isFirstParty("Xbox Game Studios"), true);
  assert.equal(isFirstParty("Microsoft Studios"), true);
  assert.equal(isFirstParty("2K"), false);
  assert.equal(isFirstParty(null), false);
});

test("rating: 0 means no rating; the bar needs both stars and count", () => {
  assert.deepEqual(ratingOf({ averageRating: 0, ratingCount: 0 }), { stars: null, count: null });
  assert.deepEqual(ratingOf({ averageRating: 4.4, ratingCount: 343 }), { stars: 4.4, count: 343 });
  assert.equal(meetsRating({ stars: 4.4, count: 343 }, 4, 10_000), false);
  assert.equal(meetsRating({ stars: 4.4, count: 12_000 }, 4, 10_000), true);
  assert.equal(meetsRating({ stars: null, count: null }, 4, 0), false);
});

test("urls, slugs, state and Game Pass names", () => {
  assert.deepEqual(slugFromUrl("https://www.microsoft.com/en-th/p/peak/9nmkf7lpvx44"), { slug: "peak", productId: "9NMKF7LPVX44" });
  assert.deepEqual(slugFromUrl("https://www.xbox.com/th-TH/games/store/minecraft/9mvxmvt8zkwc?x=1"), { slug: "minecraft", productId: "9MVXMVT8ZKWC" });
  assert.equal(slugFromUrl("https://example.com/"), null);
  assert.equal(uniqueSlug("peak", new Set(["peak"])), "peak-xbox");
  assert.equal(uniqueSlug("peak", new Set()), "peak");
  assert.equal(saleEnd("not a date"), null);
  const html = `<script>window.__PRELOADED_STATE__ = {"a":{"s":"}{\\"x"},"b":[1]};</script>`;
  assert.deepEqual(preloadedState(html), { a: { s: '}{"x' }, b: [1] });
  assert.equal(preloadedState("<html></html>"), null);
  assert.deepEqual(gamePassNames("x\nรวมอยู่ใน PC Game Pass\ny", ["CFQ7TTC0KGQ8"]).names, ["PC Game Pass"]);
  assert.deepEqual(gamePassNames("nothing", ["CFQ7TTC0KGQ8"]).names, ["pass:CFQ7TTC0KGQ8"]);
  assert.deepEqual(gamePassNames("รวมอยู่ใน PC Game Pass", []).names, []);
});

import { mediaOf as mediaOfFixture, videoDiagnosis } from "../../scripts/lib/msstore-th.ts";
const vid = (purpose: string | undefined, u: string) => ({ url: `https://cdn.trailers.xboxservices.com/${u}/manifest.m3u8`, ...(purpose ? { purpose } : {}), title: u });

test("mediaOf reads trailers from cmsVideos and videos, ignores other purposes", () => {
  const m = mediaOfFixture({ cmsVideos: [vid("trailer", "a")], videos: [vid(undefined, "b"), vid("gameplay", "c")] } as never, "2026-12-21");
  assert.deepEqual(m?.items.filter((i) => i.type === "video").map((i) => (i as { title?: string }).title), ["a", "b"]);
  assert.equal(mediaOfFixture({ cmsVideos: [], videos: null } as never, "2026-12-21"), null);
});

test("mediaOf takes HeroTrailer (the main trailer) as a trailer", () => {
  const m = mediaOfFixture({ cmsVideos: [vid("HeroTrailer", "h")], videos: [vid("Gameplay", "g")] } as never, "2026-12-21");
  assert.deepEqual(m?.items.filter((i) => i.type === "video").map((i) => (i as { title?: string }).title), ["h"]);
});

test("videoDiagnosis names the fields and purposes when no trailer is read", () => {
  assert.match(videoDiagnosis({ videos: [vid("gameplay", "c")] } as never), /video fields: videos; purposes: gameplay/);
  assert.match(videoDiagnosis({} as never), /none; purposes: no items/);
});
