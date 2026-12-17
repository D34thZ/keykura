// Site-wide navigation (labels live in the i18n dictionaries under `nav`). Add a platform (PS5, PC, Switch 3) by flipping `ready`.
// `group: "consoles"` items collapse into one "เครื่องเกม" dropdown on desktop (header); phones and the footer list every item flat.
export const NAV = [
  { href: "/", key: "home" },
  { href: "/switch2", key: "switch2", group: "consoles" },
  { href: "/editions", key: "editions", group: "consoles" },
  { href: "/playstation", key: "playstation", group: "consoles" },
  { href: "/pc", key: "pc", group: "consoles" },
  { href: "/xbox", key: "xbox", group: "consoles" },
  { href: "/games", key: "games" },
  { href: "/guides/game-key-card", key: "guide" },
  { href: "/about", key: "about" },
] as const;

export const PLATFORMS = [
  { slug: "switch-2", name: "Nintendo Switch 2", short: "Switch 2", ready: true },
  { slug: "switch-1", name: "Nintendo Switch", short: "Switch", ready: true },
  { slug: "ps5", name: "PlayStation 5", short: "PS5", ready: true },
  { slug: "pc", name: "PC", short: "PC", ready: true },
  { slug: "xbox", name: "Xbox", short: "Xbox", ready: true },
] as const;

export const SOCIAL = {
  facebook: "https://www.facebook.com/keykura.official",
};
