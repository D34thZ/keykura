-- =====================================================================
-- Seed data: lookups + 3 example games (with real sources)
-- =====================================================================

insert into platform_families (slug, name, maker) values
  ('nintendo-switch', 'Nintendo Switch', 'Nintendo'),
  ('playstation',     'PlayStation',     'Sony'),
  ('pc',              'PC',              '-');

insert into platforms (family_id, slug, name, generation, release_date, is_active) values
  (1, 'switch-1', 'Nintendo Switch',   1, '2017-03-03', true),
  (1, 'switch-2', 'Nintendo Switch 2', 2, '2025-06-05', true),
  (1, 'switch-3', 'Nintendo Switch 3', 3, null,         false),  -- placeholder, hidden
  (2, 'ps5',      'PlayStation 5',     5, '2020-11-12', false),  -- turn on when ready
  (3, 'pc',       'PC',                null, null,      false);

insert into platform_compatibility (host_platform_id, guest_platform_id, note) values
  (2, 1, 'Switch 2 runs most Switch 1 games; some get free updates or paid Switch 2 Edition upgrades');

insert into regions (code, name) values
  ('TH','Thailand'), ('ASIA','Asia'), ('JP','Japan'), ('US','United States'),
  ('EU','Europe'), ('GLOBAL','Worldwide');

insert into formats (code, name_th, is_physical, resellable) values
  ('full-cartridge', 'ตลับเต็ม (เกมอยู่ในตลับ)',              true,  true),
  ('game-key-card',  'Game-Key Card (ตลับเป็นกุญแจ ต้องดาวน์โหลด)', true,  true),
  ('cartridge',      'ตลับ (ยังไม่ยืนยันว่าตลับเต็มหรือ Game-Key)', true, true),
  ('code-in-box',    'โค้ดในกล่อง (ไม่มีตลับ)',               true,  false),
  ('digital',        'ดาวน์โหลด',                           false, false),
  ('disc',           'แผ่น (PlayStation)',                   true,  true);

insert into genres (slug, name_th) values
  ('racing','แข่งรถ'), ('shooter','ยิง'), ('action','แอ็กชัน'), ('adventure','ผจญภัย'),
  ('rpg','RPG'), ('strategy','วางแผน'), ('platformer','แพลตฟอร์ม'), ('horror','สยองขวัญ'),
  ('fighting','ต่อสู้'), ('sports','กีฬา'), ('simulation','จำลอง'), ('puzzle','ปริศนา'),
  ('party','ปาร์ตี้'), ('open-world','โลกเปิด');

insert into stores (code, name, region, currency) values
  ('eshop-th', 'Nintendo eShop (TH)', 'TH', 'THB'),
  ('eshop-us', 'Nintendo eShop (US)', 'US', 'USD'),
  ('psn-th',   'PlayStation Store (TH)', 'TH', 'THB'),
  ('steam-th', 'Steam (TH)', 'TH', 'THB'),
  ('lazada',   'Lazada', 'TH', 'THB'),
  ('shopee',   'Shopee', 'TH', 'THB');

insert into companies (slug, name) values
  ('nintendo','Nintendo'), ('rockstar','Rockstar Games'), ('sega','SEGA');

insert into sources (url, title, publisher, is_official, checked_at) values
  ('https://www.nintendo.com/th/games/switch2/lineup/index.html?category=edition',
   'Nintendo Switch 2 Edition lineup', 'Nintendo TH', true, '2026-12-14'),
  ('https://www.nintendo.com/th/games/switch2/lineup/index.html?category=soft',
   'Nintendo Switch 2 games lineup', 'Nintendo TH', true, '2026-12-14'),
  ('https://support.rockstargames.com/en-US/articles/7DU0Jwf1jSnl5o0OEbvtuQ/how-to-upgrade-my-copy-of-red-dead-redemption-from-nintendo-switch-to',
   'How to upgrade Red Dead Redemption to Switch 2', 'Rockstar Games', true, '2026-12-14'),
  ('https://nintendoeverything.com/list-of-all-prices-for-nintendo-switch-2-upgrade-packs/',
   'List of all prices for Nintendo Switch 2 Upgrade Packs', 'Nintendo Everything', false, '2026-12-14'),
  ('https://www.gematsu.com/2025/06/this-weeks-japanese-game-releases-switch-2',
   'This week''s Japanese game releases', 'Gematsu', false, '2026-12-14');

-- ---------- Example 1: Red Dead Redemption ---------------------------
insert into games (slug, title) values ('red-dead-redemption', 'Red Dead Redemption');
insert into game_genres values (1, 3), (1, 4), (1, 14);
insert into releases (game_id, platform_id, edition_name, is_upgrade_edition, base_release_id, publisher_id, thai_language) values
  (1, 1, null, false, null, 2, 'unknown'),
  (1, 2, 'Nintendo Switch 2 Edition', true, 1, 2, 'unknown');
insert into release_formats (release_id, region, format, verified, source_id, note) values
  (1, 'US', 'full-cartridge', false, null, 'ผู้ซื้อรีวิวว่าเกมอยู่ในตลับครบ - รอยืนยันกับกล่องโซนเอเชีย'),
  (2, 'TH', 'digital', true, 1, null);
insert into upgrade_packs (from_release_id, to_release_id, is_free, source_id) values (1, 2, true, 3);

-- ---------- Example 2: Pokemon Legends Z-A ---------------------------
insert into games (slug, title) values ('pokemon-legends-z-a', 'Pokémon Legends: Z-A');
insert into game_genres values (2, 5), (2, 3);
insert into releases (game_id, platform_id, edition_name, is_upgrade_edition, base_release_id, publisher_id) values
  (2, 1, null, false, null, 1),
  (2, 2, 'Nintendo Switch 2 Edition', true, 3, 1);
insert into release_formats (release_id, region, format, verified, source_id) values
  (4, 'TH', 'cartridge', true, 1),
  (4, 'TH', 'digital', true, 1);
insert into upgrade_packs (from_release_id, to_release_id, is_free, source_id) values (3, 4, false, 4);
insert into prices (upgrade_pack_id, store, currency, amount, source_id) values (2, 'eshop-us', 'USD', 9.99, 4);

-- ---------- Example 3: Puyo Puyo Tetris 2S ---------------------------
insert into games (slug, title) values ('puyo-puyo-tetris-2s', 'Puyo Puyo Tetris 2S');
insert into game_genres values (3, 12);
insert into releases (game_id, platform_id, publisher_id) values (3, 2, 3);
insert into release_formats (release_id, region, format, verified, source_id, note) values
  (5, 'JP', 'game-key-card', true, 5, null),
  (5, 'TH', 'cartridge', true, 2, 'หน้า Nintendo TH เขียนว่า "แบบตลับ" แต่ไม่ได้แยกว่าเป็นตลับเต็มหรือ Game-Key'),
  (5, 'TH', 'digital', true, 2, null);
