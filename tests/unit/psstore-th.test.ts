import assert from "node:assert/strict";
import { test } from "node:test";
import { addonFromProduct, conceptMediaFromNextData, coverOf, mediaOf, onlinePsPlusFromNextData, productFromNextData, type GqlProduct } from "../../scripts/lib/psstore-th.ts";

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

// ---- add-ons from a product page (structure copied from the real /en-th/product/<id> page, 21 Dec 2026) ----
const AID = "JP9200-PPSA02411_00-D2COLLECTION0001";
const addonPage = (opts: { thb?: boolean; sale?: boolean; legal?: string } = {}) => {
  const { thb = true, sale = true, legal = "" } = opts;
  const cta = {
    id: `ADD_TO_CART:ADD_TO_CART:${AID}-H001:OUTRIGHT`, __typename: "GameCTA", type: "ADD_TO_CART",
    price: {
      basePriceValue: 183900, discountedValue: sale ? 45900 : 183900, currencyCode: thb ? "THB" : "USD", isFree: false,
      isExclusive: false, isTiedToSubscription: false, applicability: "APPLICABLE", serviceBranding: ["NONE"], endTime: "1799420340000", displayUpsellText: "",
    },
  };
  const block = (cache: object) => ({ text: `<div><script id="env:x" type="application/json">${JSON.stringify({ cache })}</script></div>` });
  return JSON.stringify({
    props: { pageProps: { batarangs: {
      cta: block({
        [`Product:${AID}`]: { id: AID, __typename: "Product", invariantName: "Destiny 2: The Collection", name: "Destiny 2: The Collection (English, Japanese)", webctas: [{ __ref: `GameCTA:${cta.id}` }] },
        [`GameCTA:${cta.id}`]: cta,
      }),
      "game-title": block({ [`Product:${AID}`]: { id: AID, platforms: ["PS4", "PS5"], edition: { name: "" }, descriptions: [{ type: "LEGAL", value: legal }] } }),
      "media-carousel": block({ [`Product:${AID}`]: { id: AID, media: [{ role: "PORTRAIT_BANNER", type: "IMAGE", url: `${IMG}portrait.jpg` }] } }),
    } } },
  });
};

test("add-on: name, platforms, THB sale price, end date and cover come from the product page", () => {
  const p = productFromNextData(addonPage(), AID)!;
  const a = addonFromProduct(p);
  assert.equal(a.name, "Destiny 2: The Collection");
  assert.equal(a.productId, AID);
  assert.deepEqual(a.platforms, ["PS4", "PS5"]);
  assert.deepEqual(a.price, { kind: "paid", amount: 459, regular: 1839, discountPercent: 75, saleEndsAt: "2027-01-08T14:59:00.000Z" });
  assert.equal(a.image?.url, `${IMG}portrait.jpg`);
  assert.equal(a.image?.source, "psstore");
});

test("add-on: full price without a sale, null price when not THB, null product when page lacks data", () => {
  assert.deepEqual(addonFromProduct(productFromNextData(addonPage({ sale: false }), AID)!).price, { kind: "paid", amount: 1839, regular: null, discountPercent: null, saleEndsAt: null });
  assert.equal(addonFromProduct(productFromNextData(addonPage({ thb: false }), AID)!).price, null);
  assert.equal(productFromNextData(addonPage(), "OTHER-ID"), null);
  assert.equal(productFromNextData("not json", AID), null);
});

test("online PS Plus: true only when the store's own text says so", () => {
  const yes = addonPage({ legal: "<br/>*PlayStation®Plus required for online multiplayer. PlayStation Plus membership subject to recurring subscription." });
  assert.equal(onlinePsPlusFromNextData(yes, [AID]), true);
  assert.equal(onlinePsPlusFromNextData(yes, ["OTHER-ID"]), null); // another product's text does not count
  assert.equal(onlinePsPlusFromNextData(addonPage({ legal: "105 GB required" }), [AID]), null);
  assert.equal(onlinePsPlusFromNextData("not json", [AID]), null);
});
