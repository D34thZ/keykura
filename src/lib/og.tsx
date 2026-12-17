// Build-time Open Graph cards (1200×630). Server-only: reads font + logo files while building, never ships to the client.
// Look: red/white, our k-key mark, Anuphan. Platform colour only – no Nintendo/Sony/Valve/Microsoft logos or box art.
import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { formatDate, getDictionary, type Locale } from "@/i18n";
import { getEntry, type CatalogEntry } from "@/lib/catalog";
import { formatBaht } from "@/lib/money";
import { priceDate } from "@/lib/pc";
import { baht as xboxBaht, priceDate as xboxPriceDate } from "@/lib/xbox";
import { platformLabel, psPrice } from "@/lib/ps5";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = "image/png";

const RED = "#E3262F";
const BLUE = "#0070D1";
const BLACK = "#111111";
const GREEN = "#107C10"; // 5.4:1 on white
type Theme = { accent: string; soft: string };
const THEMES: Record<"red" | "blue" | "black" | "green", Theme> = {
  red: { accent: RED, soft: "#FDECEC" },
  blue: { accent: BLUE, soft: "#E8F2FB" },
  black: { accent: BLACK, soft: "#EFEFEF" },
  green: { accent: GREEN, soft: "#E8F4E8" },
};

const fontFile = (name: string) => readFileSync(join(process.cwd(), "node_modules/@fontsource/anuphan/files", name));
// satori reads .woff (not .woff2); Thai and Latin live in separate subset files, listed together in font-family so each glyph falls back to the face that has it
const FONTS = (["latin", "thai"] as const).flatMap((subset) =>
  ([400, 700] as const).map((weight) => ({
    name: subset === "latin" ? "Anuphan" : "Anuphan Thai",
    data: fontFile(`anuphan-${subset}-${weight}-normal.woff`),
    weight,
    style: "normal" as const,
  })),
);
const MARK = `data:image/svg+xml;base64,${readFileSync(join(process.cwd(), "public/brand/keykura-mark.svg")).toString("base64")}`;

type Card = { title: string; kicker?: string; price?: string; asOf?: string; theme?: Theme };

// Only draw glyphs our fonts have: satori would otherwise fetch a fallback font from Google at build time (network, flaky).
const safe = (text: string) => text.replace(/[^\u0020-\u007E\u00A0-\u024F\u0E00-\u0E7F\u2010-\u2027\u2122]/g, "").replace(/\s+/g, " ").trim();

// The Latin face has no ฿ (it would draw a tofu box and satori does not fall back per glyph), so set it in the Thai face.
const baht = (text: string) =>
  text.split(/(฿)/).map((part, i) => (part === "฿" ? <span key={i} style={{ fontFamily: "Anuphan Thai" }}>฿</span> : part));

function render({ title, kicker, price, asOf, theme = THEMES.red }: Card) {
  title = safe(title);
  const size = title.length > 60 ? 54 : title.length > 36 ? 68 : 84;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#fff", fontFamily: "Anuphan, Anuphan Thai", color: "#16161a", position: "relative" }}>
        <div style={{ display: "flex", width: "100%", height: 20, background: theme.accent }} />
        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "48px 72px 56px" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- satori, not the browser */}
            <img src={MARK} width={72} height={72} alt="" />
            <div style={{ display: "flex", marginLeft: 20, fontSize: 40, fontWeight: 700 }}>Keykura</div>
            {kicker && (
              <div style={{ display: "flex", marginLeft: "auto", padding: "8px 24px", borderRadius: 999, background: theme.soft, color: theme.accent, fontSize: 28, fontWeight: 700 }}>
                {kicker}
              </div>
            )}
          </div>
          <div style={{ display: "flex", flex: 1, alignItems: "center" }}>
            <div style={{ display: "flex", fontSize: size, fontWeight: 700, lineHeight: 1.25, letterSpacing: -1 }}>{title}</div>
          </div>
          {price && (
            <div style={{ display: "flex", alignItems: "baseline" }}>
              <div style={{ display: "flex", fontSize: 60, fontWeight: 700, color: theme.accent }}>{baht(price)}</div>
              {asOf && <div style={{ display: "flex", marginLeft: 24, fontSize: 28, color: "#5b5b66" }}>{asOf}</div>}
            </div>
          )}
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: FONTS },
  );
}

/** Card for the home page and the section pages. */
export function pageCard(title: string, kicker?: string, theme: keyof typeof THEMES = "red") {
  return render({ title, kicker, theme: THEMES[theme] });
}

const COPY = {
  th: { free: "ฟรี", upgrade: "อัปเกรด", asOf: (d: string) => `ราคา ณ ${d}`, sw2: "Nintendo Switch 2", edition: "Switch 2 Edition", pc: "PC · Steam", xbox: "Xbox" },
  en: { free: "Free", upgrade: "Upgrade", asOf: (d: string) => `Price as of ${d}`, sw2: "Nintendo Switch 2", edition: "Switch 2 Edition", pc: "PC · Steam", xbox: "Xbox" },
};

type Thb = { kind: "free" } | { kind: "paid"; amount: number } | null;
const thb = (p: Thb, free: string) => (!p ? undefined : p.kind === "free" ? free : formatBaht(p.amount));

function gameFacts(e: CatalogEntry, lang: Locale): { kicker: string; theme: keyof typeof THEMES; price?: string; date?: string } {
  const c = COPY[lang];
  switch (e.kind) {
    case "game":
      return { kicker: c.sw2, theme: "red", price: thb(e.game.thPrice, c.free), date: e.game.thPriceDate ?? undefined };
    case "edition": {
      const p = thb(e.edition.thPrice, c.free);
      return { kicker: c.edition, theme: "red", price: p && `${c.upgrade} ${p}`, date: e.edition.thCheckedAt ?? undefined };
    }
    case "ps5": {
      const main = psPrice(e.slug);
      return { kicker: platformLabel(e.ps5), theme: "blue", price: thb(main?.main?.price ?? null, c.free), date: main?.priceDate };
    }
    case "pc": {
      const p = e.pc.price;
      return { kicker: c.pc, theme: "black", price: p ? (p.free ? c.free : formatBaht(p.final)) : undefined, date: p ? priceDate(e.pc) : undefined };
    }
    case "xbox": {
      const b = xboxBaht(e.xbox);
      return { kicker: c.xbox, theme: "green", price: b === null ? undefined : b === 0 ? c.free : formatBaht(b), date: b === null ? undefined : xboxPriceDate(e.xbox) };
    }
  }
}

/** One template for every game page: name, platform, and the baht price (with its date) only when our data has one. */
export function gameCard(slug: string, lang: Locale) {
  const e = getEntry(slug);
  if (!e) return pageCard(getDictionary(lang).meta.siteTitle);
  const f = gameFacts(e, lang);
  return render({
    title: e.title,
    kicker: f.kicker,
    theme: THEMES[f.theme],
    price: f.price,
    asOf: f.price && f.date ? COPY[lang].asOf(formatDate(lang, f.date)) : undefined,
  });
}
