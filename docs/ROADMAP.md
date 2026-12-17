# Keykura roadmap

Long-term direction: `docs/VISION.md`.
Agents: take the first unchecked item in the current phase, open a PR, tick it in the same PR.

## Phase 1 – Home page (done in the first PR)
- [x] Design tokens, header/menu, footer with disclaimer
- [x] Hero with animated console-icon backdrop + key-glint gimmick (tap icons to unlock)
- [x] Sections: stats, format guide, spotlight rail, Switch 2 Edition, platforms, trust, Kagi community
- [x] Responsive phone → 4K TV, reduced-motion, Playwright on 5 sizes

## Phase 2 – Data
- [ ] Create Supabase project, run `supabase/migrations/0001_init.sql` + `supabase/seed.sql`
- [ ] Add `src/lib/supabase.ts` (anon key, read-only) and `.env.local` from `.env.example`
- [x] Import script: Nintendo TH Switch 2 list (369 games) + Switch 2 Edition list (106) with sources
- [ ] Home page reads stats + spotlight from the `release_catalog` view (keep static rendering, revalidate daily)

## Phase 3 – Pages
Note: `/games` and `/games/[slug]` are done as the JSON version (Nintendo TH data). Multi-platform pages and prices wait for Supabase.

- [x] `/games` – search + filters (platform, format, Thai language, genre), URL-driven
- [x] `/games/[slug]` – one game, all platforms, formats per region, upgrade, prices, sources
- [x] `/editions` – 106 Switch 2 Editions, free vs paid, price
- [ ] `/guides/game-key-card` – how to read the box, with our own photos
- [x] `/about` – who we are, how we verify, report-an-error form

## Phase 4 – Growth
- [ ] Thai eShop price history (prices table) + "ลดราคาอยู่" badge
- [x] Switch 2 game prices in THB (eShop TH) + daily price history
- [x] Open PS5 and PC (`platforms.is_active = true`)
- [x] PS5 prices in THB (PS Store TH) + Sony Store disc prices + daily history (`npm run snapshot:psstore-prices`)
- [ ] Admin page for verifying boxes (Supabase Auth, `admins` table)

## Phase 5 – Vision (see `docs/VISION.md`, needs the owner's go-ahead per item)
- [x] PS5 pages on the site (data in `src/data/playstation-th/`, PR #17) with PlayStation blue theme + "มีภาษาไทย" filter
- [x] Steam/PC data: Thai support + THB prices, PC black theme
- [x] Replace USD upgrade prices with THB from Thai stores (with sources); never convert currency and call it a Thai price (Nintendo eShop TH via `src/data/eshop-th/upgrade-packs.json`; USD kept only as a small "US reference price" on game pages)
- [x] Price history graph (#62): server-drawn SVG step chart (`src/components/PriceHistoryChart.tsx`, helpers in `src/lib/price-history.ts`, `node --test` in `tests/unit/`), `?range=3m|6m|1y|all` links, stats from real data only, days without a check drawn dashed. **It only appears once a game has 14 checked days** – until then pages show "กราฟจะขึ้นเมื่อครบ 14 วัน". Not done: sale-season patterns (need ≥ 1 year of history, no forecasts)
- [x] SEO before the keykura.com launch (#52): `NEXT_PUBLIC_SITE_URL` + `SITE_ENV=production`, sitemap (TH + /en, hreflang), robots, noindex on previews, JSON-LD (logo PNG), manifest (PNG icons), build-time OG images (`src/lib/og.tsx`: home, sections, one template for all game pages, TH/EN)
- [x] TH/EN language switch
  - Round 1: `app/[lang]` + `src/proxy.ts` (Thai keeps bare URLs via rewrite, English at `/en/...`, no Accept-Language redirect), type-safe dictionaries in `src/i18n/`, header switch button, header/footer/home/about/404/ComingSoon translated, hreflang + canonical, `tests/i18n.spec.ts`.
  - Round 2: `/games`, `/games/[slug]` (Switch 2, Switch 2 Edition, PS5, PC), `/editions`, `/playstation`, `/pc`, `/guides/game-key-card` translated (metadata, hreflang/canonical, JSON-LD `inLanguage`, links via `localeHref`); `UntranslatedNote` removed; unknown slugs still get their real 404 from `src/proxy.ts` (`dynamicParams` is unsupported with Cache Components, and a page-level `notFound()` answered 200 on the first cold request, so the Next 16 docs' Proxy check stays).
  - Still open: `build:static` has no proxy, so it needs its own plan for `/` vs `/th`.
- [x] Cross-platform comparison (#58): same game on Switch 2 / PS5 / PC grouped by exact normalised title (`src/lib/cross-platform.ts`, manual pairs in `src/data/cross-platform-links.json`, see `docs/cross-platform.md`), comparison table on game pages, "มีบน …" badge on list cards, `/compare` (TH/EN, in sitemap, not in NAV)
- [x] Menu clean-up (#69): `/switch2` = the old Switch 2 list (`data-platform="nintendo"`), `/games` = search across Switch 2 / Edition / PS5 / PC (slim index `src/lib/all-games*.ts`, `platform` `thai` `sale` `sort` `page` params, 48 per page), old `/games?format|box|sort=title` links → 308 to `/switch2` in `src/proxy.ts`, new NAV with a "เครื่องเกม" dropdown, `/xbox` ComingSoon (green theme). Xbox joins `ALL_PLATFORMS` when its data exists
- [x] Xbox (#74): `/xbox` green theme (`data-platform="xbox"`, #107C10, 5.4:1 on white) from `src/data/msstore-th/xbox-games.json` (editions of one game share one card – `src/lib/xbox.ts`), Xbox game pages with THB price / Game Pass / Thai / Thai-store reviews, `platform=xbox` in `/games`, Xbox in `/compare` (exact titles), daily price history `npm run snapshot:msstore-prices` (`src/data/msstore-th/price-history.json`; the daily workflow still has to be added by the owner – workflows are off-limits to agents)
- [ ] Authenticity guides per platform (PS1/PS2/Xbox first), our own photos + sources
- [ ] Xbox news section
- [ ] Marketplace: used discs/cartridges, consoles, accessories; affiliate links (owner approval, PDPA)
- [ ] Internal collector inventory: cost, condition %, market price (disc only / box only / complete), restoration log
