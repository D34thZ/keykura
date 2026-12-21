import { test } from "node:test";
import assert from "node:assert/strict";
import { channelForPublisher, gameNames, searchChannelClips, addDurations, fetchChannelClips, isoSeconds, matchTitle, normalize, pickClips, type Channel, type Clip, type GetJson } from "../../scripts/lib/youtube.ts";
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

// ---- officialSite discovery (issue #93) ----
import { channelRef, discoverChannel, extractChannelRefs, pickMain, resolveOfficialSites, sameSiteCandidates } from "../../scripts/lib/youtube-discover.ts";

const UC1 = "UC" + "a".repeat(22);
const UC2 = "UC" + "b".repeat(22);
const FIXTURE = `<html><body>
<a href="https://www.youtube.com/channel/${UC1}">YT</a>
<a class="x" href='https://youtube.com/@CapcomUSA?sub=1'>handle</a>
<a href=https://www.youtube.com/user/SomeUser>user</a>
<a href="//www.youtube.com/c/BrandName">custom</a>
<a href="https://m.youtube.com/channel/${UC2}/videos">m</a>
<a href="https://www.youtube.com/watch?v=dQw4w9WgXcQ">video</a>
<a href="https://youtu.be/dQw4w9WgXcQ">short link</a>
<a href="https://www.youtube.com/playlist?list=PL123">pl</a>
<a href="https://www.youtube.com/shorts/abc">s</a>
<a href="https://www.youtube.com/embed/abc">e</a>
<a href="https://www.youtube.com/results?search_query=x">r</a>
<a href="https://notyoutube.com/@fake">fake host</a>
<a href="https://www.youtube.com/channel/UCshort">bad id</a>
<p>https://www.youtube.com/@NotAnAttribute</p>
<a href="https://www.youtube.com/&#64;x">entity</a>
</body></html>`;

test("channelRef: channel / @handle / user / c, never single videos", () => {
  assert.deepEqual(channelRef(`https://www.youtube.com/channel/${UC1}`), { kind: "id", value: UC1 });
  assert.deepEqual(channelRef("https://www.youtube.com/@Capcom"), { kind: "handle", value: "@Capcom" });
  assert.deepEqual(channelRef("https://youtube.com/user/Foo"), { kind: "user", value: "Foo" });
  assert.deepEqual(channelRef("https://www.youtube.com/c/Foo"), { kind: "custom", value: "Foo" });
  for (const u of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ", "https://www.youtube.com/playlist?list=PL1", "https://www.youtube.com/shorts/x", "https://www.youtube.com/", "https://evil.com/@x", "not a url"]) assert.equal(channelRef(u), null, u);
});

test("extractChannelRefs reads href attributes of raw HTML in page order, deduped", () => {
  const refs = extractChannelRefs(FIXTURE + `<a href="https://www.youtube.com/@capcomusa">dup</a>`);
  assert.deepEqual(refs.map((r) => `${r.kind}:${r.value}`), [`id:${UC1}`, "handle:@CapcomUSA", "user:SomeUser", "custom:BrandName", `id:${UC2}`]);
});

test("sameSiteCandidates: same host footer/social pages only, max 3", () => {
  const html = `<a href="/about">a</a><a href="https://www.site.com/social/">b</a><a href="https://other.com/about">c</a><a href="/games">d</a><a href="/contact">e</a><a href="/press">f</a>`;
  assert.deepEqual(sameSiteCandidates(html, "https://www.site.com/"), ["https://www.site.com/about", "https://www.site.com/social/", "https://www.site.com/contact"]);
});

test("pickMain prefers the English/global channel", () => {
  assert.equal(pickMain([{ title: "CAPCOM Japan" }, { title: "カプコン公式" }, { title: "Capcom" }])?.title, "Capcom");
  assert.equal(pickMain([{ title: "Brand" }, { title: "Brand 2" }])?.title, "Brand");
});

test("discoverChannel / resolveOfficialSites: verified from the site, skipped (logged) otherwise", async () => {
  const pages: Record<string, string> = {
    "https://good.com/": `<a href="https://www.youtube.com/@GoodGames">y</a>`,
    "https://deep.com/": `<a href="/social">s</a>`,
    "https://deep.com/social": `<a href="https://www.youtube.com/channel/${UC1}">y</a>`,
    "https://none.com/": `<a href="https://www.youtube.com/watch?v=dQw4w9WgXcQ">v</a>`,
  };
  const fetchHtml = async (u: string) => (pages[u] !== undefined ? { html: pages[u], url: u } : null);
  const get: GetJson = async (ep, p) => {
    assert.equal(ep, "channels");
    if (p.forHandle === "@GoodGames") return { items: [{ id: UC2, snippet: { title: "Good Games" } }] };
    if (p.id === UC1) return { items: [{ id: UC1, snippet: { title: "Deep" } }] };
    return { items: [] };
  };
  const logs: string[] = [];
  const base = { owner: "publisher" as const };
  const out = await resolveOfficialSites(get, fetchHtml, [
    { channelId: "", officialSite: "https://good.com/", name: "Good", ...base },
    { channelId: "", officialSite: "https://deep.com/", name: "Deep", ...base },
    { channelId: "", officialSite: "https://none.com/", name: "None", ...base },
    { channelId: "", officialSite: "https://down.com/", name: "Down", ...base },
    { channelId: "UCfixed", name: "Fixed", ...base },
  ], { units: 0 }, (m) => logs.push(m));
  assert.deepEqual(out.map((c) => [c.name, c.channelId]), [["Good", UC2], ["Deep", UC1], ["Fixed", "UCfixed"]]);
  assert.ok(logs.some((l) => /None: NOT verified - no youtube.com channel link/.test(l)));
  assert.ok(logs.some((l) => /Down: NOT verified - .* could not be fetched/.test(l)));
  assert.ok(logs.some((l) => /verified 2 \[Good, Deep\]; not verified 2 \[None, Down\]/.test(l)));
  assert.equal(await discoverChannel(get, fetchHtml, { channelId: "", officialSite: "https://none.com/", name: "N", ...base }, { units: 0 }, () => {}), null);
});

// ---- issue #105: wider but still exact matching ----
test("edition / platform tails of the store title are not required in the clip title", () => {
  assert.deepEqual(gameNames("Resident Evil 4 Gold Edition"), ["resident evil 4 gold edition", "resident evil 4"]);
  assert.equal(gameNames("Sonic Frontiers - Definitive Edition")[1], "sonic frontiers");
  assert.equal(gameNames("METAL GEAR SOLID 4: Guns of the Patriots - Master Collection Version")[1], "metal gear solid 4 guns of the patriots");
  assert.equal(gameNames("Suikoden I&II HD Remaster for Nintendo Switch™ 2")[1], "suikoden i and ii hd remaster");
  assert.equal(matchTitle("Resident Evil 3 Deluxe Edition", "Resident Evil 3 | Launch Trailer"), "launch-trailer");
  assert.equal(matchTitle("Sonic Frontiers - Definitive Edition", "Sonic Frontiers | Nintendo Switch 2 Trailer"), "switch2-trailer");
  assert.equal(matchTitle("Kunitsu-Gami: Path of the Goddess", "Kunitsu-Gami Path of the Goddess - Launch Trailer"), "launch-trailer");
});

test("never another release: remake, other number, DLC/pass, crossover, one-word names", () => {
  assert.equal(matchTitle("Resident Evil 4", "Resident Evil 4 Remake - Official Trailer"), null);
  assert.equal(matchTitle("Resident Evil 4 Gold Edition", "Resident Evil 4 Remake - Official Trailer"), null);
  assert.equal(matchTitle("Resident Evil 4 Remake", "Resident Evil 4 Remake - Official Trailer"), "trailer"); // own title says remake
  assert.equal(matchTitle("Resident Evil 2 Deluxe Edition", "Resident Evil 3 | Launch Trailer"), null);
  assert.equal(matchTitle("Sonic Frontiers", "Sonic X Shadow Generations - Launch Trailer"), null);
  assert.equal(matchTitle("Shadow Generations", "Sonic X Shadow Generations - Launch Trailer"), null);
  assert.equal(matchTitle("It Takes Two - Friend's Pass", "It Takes Two - Official Trailer"), null); // a pass is not the game
  assert.equal(matchTitle("KINGDOM HEARTS III + Re Mind (DLC)", "KINGDOM HEARTS III - Trailer"), null);
  assert.equal(matchTitle("Kingdom Hearts Collection Edition", "Kingdom Trailer"), null);
  assert.equal(matchTitle("Two Point Museum", "Two Point Hospital Trailer"), null);
});

test("pickClips: edition game and base game do not steal the clip of a longer-named game", () => {
  const g = [{ slug: "re4-gold", title: "Resident Evil 4 Gold Edition" }, { slug: "re4-remake", title: "Resident Evil 4 Remake" }];
  const r = pickClips(g, [clip("a", "Resident Evil 4 Remake - Launch Trailer")]);
  assert.deepEqual(Object.keys(r), ["re4-remake"]);
});

test("search.list: only the listed channel, 100 units per call, publisher needs an explicit entry", async () => {
  const get: GetJson = async (ep, p) => {
    assert.equal(ep, "search");
    assert.equal(p.channelId, "UCa");
    return { items: [{ id: { videoId: "AAAAAAAAAAA" }, snippet: { title: "Persona 3 Reload Trailer", channelId: "UCa", publishedAt: "2026-01-01T00:00:00Z" } }, { id: { videoId: "BBBBBBBBBBB" }, snippet: { title: "Persona 3 Reload Trailer", channelId: "UCother" } }] };
  };
  const quota = { units: 0 };
  const r = await searchChannelClips(get, { channelId: "UCa", name: "SEGA" }, "Persona 3 Reload", quota);
  assert.deepEqual(r.map((c) => c.youtubeId), ["AAAAAAAAAAA"]);
  assert.equal(quota.units, 100);
  const chans = [{ channelId: "UCa", publishers: ["SEGA", "Electronic Arts"] }, { channelId: "UCb" }];
  assert.equal(channelForPublisher(chans, "sega"), "UCa");
  assert.equal(channelForPublisher(chans, "Konami"), null);
  assert.equal(channelForPublisher(chans, undefined), null);
});
