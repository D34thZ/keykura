<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Keykura – rules for every coding agent (Claude Code, Codex, others)

Long-term vision and scope: `docs/VISION.md` (read it before proposing features).

Keykura (คีย์คุระ) is a Thai-language game-info site: for each game it shows whether it is a full cartridge,
Game-Key Card, code-in-box or digital-only, whether it supports Thai, cross-console upgrades, and Thai prices.
Every fact must have a source. Users are Thai gamers of all ages, on phones up to 4K TVs.

## Roles
- **Project lead / reviewer: Friday (Claude in the owner's chat).** Writes the plan in `docs/ROADMAP.md`,
  reviews every PR against this file, and has the final say on design and data accuracy.
- **Builders: Claude Code and Codex.** Pick one unchecked task from `docs/ROADMAP.md` (or the issue you were
  tagged on), work on a branch `feat/<short-name>` or `fix/<short-name>`, open a PR. Never push to `main`.
- **Tester: the other agent.** Claude builds → Codex reviews (`@codex review`), Codex builds → Claude reviews.
- **Merging:** Friday merges a PR only after (1) CI is green on all 5 screen sizes and (2) Friday has reviewed it
  against this file. Anything touching data sources, money, secrets or deleting content waits for the owner.
- **Owner (บอส):** sets direction, can veto or revert any merge, and approves the exceptions above.

## Commands
- `npm run dev` – local dev server
- `npm run check` – lint + typecheck + build + Playwright on 5 screen sizes. Must pass before a PR is ready.
- `npm run build:static` – static copy in `out/` for previews
- Local Playwright with system Chrome: `PW_CHROME=/path/to/chrome npm run test:e2e`

## Non-negotiables (review rules – treat a break as P1)
1. **Data accuracy.** Never invent game facts, prices, dates or formats. Every value shown to users must
   come from a row with a `source_id` (see `supabase/migrations`). Unknown = show "ยังไม่ยืนยัน", not a guess.
   Nintendo TH "แบบตลับ" means `cartridge` (unverified), never `full-cartridge`, until a real box is checked.
2. **Performance budget.**
   - Only animate `transform` and `opacity`. No layout-triggering animations, no `filter: blur` on moving things.
   - The hero canvas (`src/components/GameBackdrop.tsx`) must pause when off-screen or the tab is hidden,
     must not run with `prefers-reduced-motion`, and must keep the device-pixel budget (≤ 3.2M px per frame).
   - No new client-side dependency over 15 KB gzip without a note in the PR explaining why.
   - Pages are static by default. Server work only where data must be fresh.
3. **Every screen size.** Test 390 px phone → 4K TV (the Playwright projects). Use `rem`/`clamp()` for sizes
   that should grow on TVs; keep tap targets ≥ 44 px; focus states must stay visible (TV remotes use them).
4. **Design language.** Red `#E3262F` + white, lots of space, rounded cards (Apple calm × Nintendo friendly).
   Thai font: Anuphan. One idea per section. Fun = small touches (key glint, unlock pop), never clutter.
5. **Accessibility.** Real headings in order, `alt` on images, labels on inputs, colour is never the only signal.
6. **Legal/brand.** No platform/publisher logos, and no character art we made ourselves. **Cover/product images that the
   official store itself shows are allowed** (Nintendo, PlayStation Store/Sony, Steam, Microsoft Store): hotlink from that
   store's CDN only (allowlist in `scripts/lib/image-hosts.ts`), never edit/crop their content, never keep copies in the repo,
   and always show the credit "ภาพ: <store>" on every image. Owner approved 17 Dec 2026 (copyright risk accepted).
   Videos from YouTube only from the official channels in `src/data/youtube-channels.json`, embedded via youtube-nocookie when the user presses play – owner approved 19 Dec 2026.
   Game names in text are fine. Footer disclaimer stays on every page. Mascot "Kagi" and the k-key logo are ours.
7. **Next.js version.** This project uses a recent Next.js; read `node_modules/next/dist/docs/` before using an API.

## PR checklist (copy into every PR)
- [ ] `npm run check` passes locally
- [ ] Screenshots: phone + desktop (+ TV if layout changed) – attach them to the PR, do not commit image files
- [ ] Every new fact on screen has a source
- [ ] No new heavy dependency / animation outside the budget
