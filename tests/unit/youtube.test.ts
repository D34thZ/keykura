import { test } from "node:test";
import assert from "node:assert/strict";
import { addDurations, fetchChannelClips, isoSeconds, matchTitle, normalize, pickClips, type Channel, type Clip, type GetJson } from "../../scripts/lib/youtube.ts";
import { mediaVideo } from "../../scripts/lib/media.ts";

const games = [
  { slug: "mario-kart-world", title: "Mario Kart World" },
  { slug: "mario-kart-8-deluxe", title: "Mario Kart 8 Deluxe" },
  { slug: "pokemon-legends-z-a", title: "Pokémon™ Legends: Z-A" },
  { slug: "kirby", title: "Kirby" },
  { slug: "kirby-air-riders", title: "Kirby Air Riders" },
];
const clip = (id: string, title: string, over: Partial<Clip> = {}): Clip => ({ youtubeId: id.padEnd(11, "x"), title, channelId: "UCa", channelName: "Nintendo", publishedAt: "2026-01-01T00:00:00Z", durationSec: 120, ...over });

test("normalize", () => assert.equal(normalize("Pokémon™ Legends: Z-A"), "pokemon legends z a"));

test("matches the right game only", () => {
  assert.equal(matchTitle("Mario Kart World", "Mario Kart World – Nintendo Switch 2 Launch Trailer"), "switch2-trailer");
  assert.equal(matchTitle("Mario Kart World", "Mario Kart World - Overview Trailer"), "launch-trailer");
  assert.equal(matchTitle("Mario Kart World", "Mario Kart 8 Deluxe – Official Trailer"), null);
  assert.equal(matchTitle("Mario Kart 8 Deluxe", "Mario Kart 8 Deluxe – Official Trailer"), "trailer");
  assert.equal(matchTitle("Mario Kart", "Mario Kart 8 Deluxe – Official Trailer"), null); // sequel number
  assert.equal(matchTitle("Pokémon™ Legends: Z-A", "Pokemon Legends Z-A Nintendo Switch 2 Edition Trailer"), "switch2-trailer");
  assert.equal(matchTitle("Mario Kart World", "Mario Kart World Gameplay Switch 2"), "gameplay");
});

test("DLC, soundtrack, commentary and hint-less titles do not match", () => {
  for (const t of ["Mario Kart World DLC Trailer", "Mario Kart World Soundtrack", "Mario Kart World OST", "Mario Kart World Review", "Mario Kart World Booster Course Pass Trailer", "Mario Kart World – Developer interview"]) {
    assert.equal(matchTitle("Mario Kart World", t), null, t);
  }
  assert.equal(matchTitle("Mario Kart World", "Mario Kart World wins an award"), null); // no trailer/Switch hint
});

test("pickClips: longest name wins, <=2 per game, order, Shorts/live/long dropped", () => {
  const clips = [
    clip("a", "Kirby Air Riders – Nintendo Switch 2 Trailer"), // goes to Kirby Air Riders, not Kirby
    clip("b", "Mario Kart World Gameplay", { publishedAt: "2026-06-01T00:00:00Z" }),
    clip("c", "Mario Kart World Overview Trailer"),
    clip("d", "Mario Kart World – Nintendo Switch 2 Trailer", { publishedAt: "2025-01-01T00:00:00Z" }),
    clip("e", "Mario Kart World Trailer #Shorts", { durationSec: 30 }),
    clip("f", "Mario Kart World Trailer live", { live: true, durationSec: 5000 }),
    clip("g", "Mario Kart World Full Trailer Marathon", { durationSec: 1200 }),
    clip("h", "Mario Kart 8 Deluxe – Launch Trailer"),
  ];
  const r = pickClips(games, clips);
  assert.deepEqual(r["mario-kart-world"].map((p) => p.youtubeId[0]), ["d", "c"]);
  assert.deepEqual(r["mario-kart-8-deluxe"].map((p) => p.youtubeId[0]), ["h"]);
  assert.deepEqual(r["kirby-air-riders"].map((p) => p.youtubeId[0]), ["a"]);
  assert.equal(r["kirby"], undefined);
  assert.equal(r["mario-kart-world"][0].matchedBy, "switch2-trailer");
});

test("isoSeconds", () => {
  assert.equal(isoSeconds("PT1M30S"), 90);
  assert.equal(isoSeconds("PT1H"), 3600);
  assert.equal(isoSeconds("P0D"), 0);
  assert.equal(isoSeconds("x"), null);
});

test("API flow with fixtures: channels -> playlistItems (paged) -> videos; no search.list", async () => {
  const called: string[] = [];
  const get: GetJson = async (ep, p) => {
    called.push(ep);
    if (ep === "channels") return { items: [{ id: "UCa", contentDetails: { relatedPlaylists: { uploads: "UUa" } } }] };
    if (ep === "playlistItems")
      return p.pageToken
        ? { items: [{ contentDetails: { videoId: "BBBBBBBBBBB", videoPublishedAt: "2026-02-01T00:00:00Z" }, snippet: { title: "Mario Kart World Gameplay" } }] }
        : { nextPageToken: "n", items: [{ contentDetails: { videoId: "AAAAAAAAAAA", videoPublishedAt: "2026-01-01T00:00:00Z" }, snippet: { title: "Mario Kart World Switch 2 Trailer" } }, { contentDetails: { videoId: "CCCCCCCCCCC" }, snippet: { title: "Private video" } }] };
    if (ep === "videos") return { items: [{ id: "AAAAAAAAAAA", contentDetails: { duration: "PT2M" }, snippet: { liveBroadcastContent: "none" } }, { id: "BBBBBBBBBBB", contentDetails: { duration: "PT20S" }, snippet: { liveBroadcastContent: "none" } }] };
    throw new Error("unexpected " + ep);
  };
  const ch: Channel[] = [{ channelId: "UCa", name: "Nintendo", owner: "Nintendo", verifiedBy: "x" }];
  const quota = { units: 0 };
  const clips = await fetchChannelClips(get, ch, 5, quota);
  assert.equal(clips.length, 2);
  const timed = await addDurations(get, clips, quota);
  const r = pickClips(games, timed);
  assert.deepEqual(r["mario-kart-world"].map((p) => p.youtubeId), ["AAAAAAAAAAA"]); // B is a 20 s Short
  assert.equal(quota.units, 4);
  assert.ok(!called.includes("search"));
});

test("a YouTube clip becomes a gallery video with its channel credit", () => {
  const v = mediaVideo("nintendo", { youtubeId: "AAAAAAAAAAA", poster: "https://i.ytimg.com/vi/AAAAAAAAAAA/hqdefault.jpg", channel: "Nintendo Official Channel (Southeast Asia)" });
  assert.equal(v?.channel, "Nintendo Official Channel (Southeast Asia)");
  assert.equal(v?.poster, "https://i.ytimg.com/vi/AAAAAAAAAAA/hqdefault.jpg");
});
