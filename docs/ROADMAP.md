# Keykura roadmap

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
- [ ] Open PS5 and PC (`platforms.is_active = true`)
- [ ] Admin page for verifying boxes (Supabase Auth, `admins` table)
