// Site-wide navigation. Add a platform (PS5, PC, Switch 3) by flipping `ready`.
export const NAV = [
  { href: "/games", label: "เกมทั้งหมด" },
  { href: "/editions", label: "Switch 2 Edition" },
  { href: "/playstation", label: "PS5" },
  { href: "/pc", label: "PC" },
  { href: "/guides/game-key-card", label: "เช็กกล่องเกม" },
  { href: "/about", label: "เกี่ยวกับเรา" },
] as const;

export const PLATFORMS = [
  { slug: "switch-2", name: "Nintendo Switch 2", short: "Switch 2", ready: true },
  { slug: "switch-1", name: "Nintendo Switch", short: "Switch", ready: true },
  { slug: "ps5", name: "PlayStation 5", short: "PS5", ready: true },
  { slug: "pc", name: "PC", short: "PC", ready: true },
] as const;

export const SOCIAL = {
  facebook: "https://www.facebook.com/keykura.official",
};
