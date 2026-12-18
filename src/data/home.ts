import { PC_CHECKED_AT, PC_GAMES } from "@/lib/pc";
import { XBOX_GAMES, XBOX_GROUPS, XBOX_CHECKED_AT, XBOX_STORE_URL } from "@/lib/xbox";
import { GAMES, hasCartridge } from "@/lib/games";
import { PS5_GAMES, psPrice, PS_STORE_CHECKED_AT, PS_STORE_URL, SONY_STORE_CHECKED_AT, SONY_STORE_URL } from "@/lib/ps5";
import { NT_LANG_CHECKED_AT, NT_LANG_URL } from "@/lib/nintendo-lang";
import { EDITIONS as ALL_EDITIONS, TH_PRICE_CHECKED_AT, ESHOP_TH_URL } from "@/lib/editions";

// Home page content. Every figure here has a source in `SOURCES`.
// When Supabase is connected, these come from the `release_catalog` view instead.

export const SOURCES = {
  ntLineup: {
    name: "Nintendo Thailand",
    label: "Nintendo Thailand – รายชื่อเกม Nintendo Switch 2",
    url: "https://www.nintendo.com/th/games/switch2/lineup/index.html?category=soft",
    checked: "2026-12-14",
  },
  ntEditions: {
    name: "Nintendo Thailand",
    label: "Nintendo Thailand – Nintendo Switch 2 Edition",
    url: "https://www.nintendo.com/th/games/switch2/lineup/index.html?category=edition",
    checked: "2026-12-14",
  },
  eshopTh: {
    name: "Nintendo eShop",
    label: "Nintendo eShop ไทย – ราคาแพ็กอัปเกรด",
    url: ESHOP_TH_URL,
    checked: TH_PRICE_CHECKED_AT,
  },
  ntLanguages: {
    name: "Nintendo Thailand",
    label: "แคตตาล็อก Nintendo TH – ภาษาที่รองรับ",
    url: NT_LANG_URL,
    checked: NT_LANG_CHECKED_AT,
  },
  upgradePrices: {
    name: "Nintendo Everything",
    label: "Nintendo Everything – ราคาอ้างอิงสหรัฐฯ (Upgrade Pack)",
    url: "https://nintendoeverything.com/list-of-all-prices-for-nintendo-switch-2-upgrade-packs/",
    checked: "2026-12-14",
  },
  playstation: {
    name: "PlayStation Thailand",
    label: "PlayStation Thailand – เกม PS5",
    url: "https://www.playstation.com/th-th/ps5/games/",
    checked: PS5_GAMES.map((g) => g.checkedAt).sort().at(-1)!.slice(0, 10),
  },
  psStore: {
    name: "PlayStation Store",
    label: "PlayStation Store ไทย – ราคาเกม PS5",
    url: PS_STORE_URL,
    checked: PS_STORE_CHECKED_AT,
  },
  sonyStore: {
    name: "Sony Store",
    label: "Sony Store ไทย – ราคาแผ่น",
    url: SONY_STORE_URL,
    checked: SONY_STORE_CHECKED_AT,
  },
  steam: {
    name: "Steam",
    label: "Steam – ร้านค้าไทย (ภาษา ราคา รีวิว)",
    url: "https://store.steampowered.com/",
    checked: PC_CHECKED_AT.slice(0, 10),
  },
  msstore: {
    name: "Microsoft Store ไทย",
    label: "Microsoft Store ไทย – เกม Xbox (ราคา Game Pass ภาษา รีวิว)",
    url: XBOX_STORE_URL,
    checked: XBOX_CHECKED_AT.slice(0, 10),
  },
} as const;

export type SourceKey = keyof typeof SOURCES;

const paidThb = (p: { kind: string } | null | undefined) => p?.kind === "paid";

/** Entries (Nintendo games + Switch 2 Editions, PS5, PC and Xbox games) that carry a confirmed THB price from an official store. */
export function countThbPrices() {
  const nintendo = GAMES.filter((g) => paidThb(g.thPrice)).length;
  const editions = ALL_EDITIONS.filter((e) => paidThb(e.thPrice) || paidThb(e.gamePrice)).length;
  const ps = PS5_GAMES.filter((g) => paidThb(psPrice(g.slug)?.main?.price)).length;
  const pc = PC_GAMES.filter((g) => g.price && !g.price.free && g.price.currency === "THB").length;
  const xbox = XBOX_GAMES.filter((g) => g.price?.kind === "paid").length;
  return nintendo + editions + ps + pc + xbox;
}

/** Home-page numbers, counted from the data files at build time (never typed by hand). `sources` = keys of SOURCES. */
export const STATS: { id: "switch2" | "cartridge" | "editions" | "ps5" | "pc" | "xbox" | "thb"; value: number; sources: readonly SourceKey[] }[] = [
  { id: "switch2", value: GAMES.length, sources: ["ntLineup"] },
  { id: "cartridge", value: GAMES.filter(hasCartridge).length, sources: ["ntLineup"] },
  { id: "editions", value: ALL_EDITIONS.length, sources: ["ntEditions"] },
  { id: "ps5", value: PS5_GAMES.length, sources: ["playstation"] },
  { id: "pc", value: PC_GAMES.length, sources: ["steam"] },
  { id: "xbox", value: XBOX_GROUPS.length, sources: ["msstore"] },
  { id: "thb", value: countThbPrices(), sources: ["eshopTh", "psStore", "steam", "msstore"] },
];
export const EDITIONS_COUNT = ALL_EDITIONS.length;

export type Format = "full-cartridge" | "game-key-card" | "code-in-box" | "digital";

export const FORMATS: {
  code: Format; title: string; desc: string; resell: boolean; tone: "ok" | "warn" | "red";
}[] = [
  { code: "full-cartridge", title: "ตลับเต็ม", desc: "เกมอยู่ในตลับครบ เสียบแล้วเล่นได้เลย", resell: true, tone: "ok" },
  { code: "game-key-card", title: "Game-Key Card", desc: "ตลับเป็นแค่กุญแจ ต้องดาวน์โหลดเกมก่อนเล่น", resell: true, tone: "warn" },
  { code: "code-in-box", title: "โค้ดในกล่อง", desc: "ในกล่องมีแค่โค้ด ไม่มีตลับ ผูกกับบัญชีหลังกรอกโค้ด", resell: false, tone: "red" },
  { code: "digital", title: "ดาวน์โหลด", desc: "ซื้อใน eShop ผูกกับบัญชีของเรา", resell: false, tone: "red" },
];

export type Spotlight = {
  title: string; publisher: string; genre: string;
  formats: ("cartridge" | "digital")[]; // as listed on Nintendo TH (cartridge = not yet verified full vs key)
};

export const SPOTLIGHT: Spotlight[] = [
  { title: "Mario Kart World", publisher: "Nintendo", genre: "แข่งรถ", formats: ["cartridge", "digital"] },
  { title: "Donkey Kong Bananza", publisher: "Nintendo", genre: "แพลตฟอร์ม 3D", formats: ["cartridge", "digital"] },
  { title: "Pokémon Pokopia", publisher: "Nintendo", genre: "จำลองชีวิต", formats: ["cartridge", "digital"] },
  { title: "Kirby Air Riders", publisher: "Nintendo", genre: "แข่งรถ", formats: ["cartridge", "digital"] },
  { title: "Splatoon Raiders", publisher: "Nintendo", genre: "แอ็กชัน", formats: ["cartridge", "digital"] },
  { title: "Hogwarts Legacy", publisher: "WB Games", genre: "แอ็กชัน RPG", formats: ["cartridge", "digital"] },
  { title: "Street Fighter 6", publisher: "Capcom", genre: "ต่อสู้", formats: ["digital"] },
  { title: "Resident Evil Requiem", publisher: "Capcom", genre: "สยองขวัญ", formats: ["digital"] },
];

export const EDITIONS = {
  free: ["Red Dead Redemption", "Hollow Knight: Silksong", "Hades II", "No Man's Sky", "Cult of the Lamb"],
  paid: [
    { title: "Super Mario Bros. Wonder", slug: "super-mario-bros-wonder-nintendo-switch-2-edition-meetup-in-bellabel-park" },
    { title: "Kirby and the Forgotten Land", slug: "kirby-and-the-forgotten-land-nintendo-switch-2-edition-star-crossed-world" },
    { title: "Pokémon Legends: Z-A", slug: "pokemon-legends-z-a-nintendo-switch-2-edition" },
    { title: "Zelda: Tears of the Kingdom", slug: "the-legend-of-zelda-tears-of-the-kingdom-nintendo-switch-2-edition", note: "ฟรีกับ NSO + Expansion Pack (ตามรายการสหรัฐฯ)" },
    { title: "Animal Crossing: New Horizons", slug: "animal-crossing-new-horizons-nintendo-switch-2-edition" },
  ].flatMap((p) => {
    // Thai eShop price (THB). Skipped if we have no confirmed Thai price – never fall back to a guess.
    const th = ALL_EDITIONS.find((e) => e.slug === p.slug)?.thPrice;
    return th?.kind === "paid" ? [{ title: p.title, note: p.note, thb: th.amount }] : [];
  }),
};
