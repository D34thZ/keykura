// Site-wide navigation (labels live in the i18n dictionaries under `nav`). Add a platform (PS5, PC, Switch 3) by flipping `ready`.
export const NAV = [
  { href: "/games", key: "games" },
  { href: "/editions", key: "editions" },
  { href: "/playstation", key: "playstation" },
  { href: "/pc", key: "pc" },
  { href: "/guides/game-key-card", key: "guide" },
  { href: "/about", key: "about" },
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
