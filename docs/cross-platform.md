# Cross-platform links (Switch 2 / PS5 / PC)

Game pages show a "เล่นได้บนเครื่องไหนบ้าง" comparison table when the same game is on more than one platform,
and `/compare` lists every such game. URLs of existing game pages never change.

## How groups are found (`src/lib/cross-platform.ts`)
- Title is normalised (lowercase, no ™®©, no accents) and a trailing platform word is dropped
  (`Apex Legends PS5`, `Game (PS5)`, `Game (PC)`).
- Two entries are grouped only when the normalised titles are **exactly equal** on different platforms. No fuzzy matching.
- `Nintendo Switch 2 Edition` is **not** stripped, so an Edition never joins the regular Switch 2 game.
- If one platform has two or more entries with the same normalised title, that title is not grouped at all.
- Thai-only PS5 names (e.g. ก็อดออฟวอร์ แร็กนาร็อก) simply don't match unless added by hand below.

## Adding a pair by hand: `src/data/cross-platform-links.json`
```json
[
  { "slugs": ["some-switch2-slug", "some-ps5-slug"], "note": "why these are the same game" }
]
```
- `slugs` are game-page slugs (`/games/<slug>`), at most one per platform, at least two platforms.
- Manual entries win over automatic ones. A slug that doesn't exist, or two slugs on the same platform, makes the entry ignored.
- Only link games you checked are the same release (not a remaster, edition or bundle).

## What the table shows
Only values that exist in our data; everything else says "ยังไม่ยืนยัน". Prices are download prices (eShop TH / PS Store TH / Steam TH)
with store and date. "ถูกสุดตอนนี้" appears only when ≥ 2 platforms have a real price and they are not all equal.
Nintendo TH "แบบตลับ" stays "ตลับ (รอยืนยันชนิด)".
