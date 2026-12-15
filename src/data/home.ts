import { PC_CHECKED_AT } from "@/lib/pc";
import { PS5_GAMES } from "@/lib/ps5";

// Home page content. Every figure here has a source in `SOURCES`.
// When Supabase is connected, these come from the `release_catalog` view instead.

export const SOURCES = {
  ntLineup: {
    label: "Nintendo Thailand – รายชื่อเกม Nintendo Switch 2",
    url: "https://www.nintendo.com/th/games/switch2/lineup/index.html?category=soft",
    checked: "2026-12-14",
  },
  ntEditions: {
    label: "Nintendo Thailand – Nintendo Switch 2 Edition",
    url: "https://www.nintendo.com/th/games/switch2/lineup/index.html?category=edition",
    checked: "2026-12-14",
  },
  upgradePrices: {
    label: "Nintendo Everything – ราคา Upgrade Pack ทุกเกม",
    url: "https://nintendoeverything.com/list-of-all-prices-for-nintendo-switch-2-upgrade-packs/",
    checked: "2026-12-14",
  },
  playstation: {
    label: "PlayStation Thailand – เกม PS5",
    url: "https://www.playstation.com/th-th/ps5/games/",
    checked: PS5_GAMES.map((g) => g.checkedAt).sort().at(-1)!.slice(0, 10),
  },
  steam: {
    label: "Steam – ร้านค้าไทย (ภาษา ราคา รีวิว)",
    url: "https://store.steampowered.com/",
    checked: PC_CHECKED_AT.slice(0, 10),
  },
} as const;

export const STATS = [
  { value: 369, label: "เกม Switch 2 ในไทย", source: "ntLineup" },
  { value: 71, label: "เกมที่มีแบบตลับ", source: "ntLineup" },
  { value: 106, label: "เกมที่มี Switch 2 Edition", source: "ntEditions" },
] as const;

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
    { title: "Super Mario Bros. Wonder", usd: 19.99 },
    { title: "Kirby and the Forgotten Land", usd: 19.99 },
    { title: "Pokémon Legends: Z-A", usd: 9.99 },
    { title: "Zelda: Tears of the Kingdom", usd: 9.99, note: "ฟรีกับ NSO + Expansion Pack" },
    { title: "Animal Crossing: New Horizons", usd: 4.99 },
  ],
};
