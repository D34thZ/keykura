-- =====================================================================
-- Thai Game Database — schema v1 (Supabase / PostgreSQL)
-- Start with Nintendo Switch 1/2; PS5, PS6, PC, Switch 3 can be
-- added later just by inserting rows (no schema change needed).
-- =====================================================================

-- ---------- 1. Platforms ---------------------------------------------
-- family = the brand line (Nintendo Switch, PlayStation, PC)
create table platform_families (
  id          smallserial primary key,
  slug        text unique not null,          -- 'nintendo-switch', 'playstation', 'pc'
  name        text not null,
  maker       text not null                  -- 'Nintendo', 'Sony', '-'
);

-- platform = one console/generation (Switch 1, Switch 2, PS5 ...)
create table platforms (
  id            smallserial primary key,
  family_id     smallint not null references platform_families(id),
  slug          text unique not null,        -- 'switch-2', 'ps5', 'pc'
  name          text not null,
  generation    smallint,                    -- 1, 2, 3 ... (order inside a family)
  release_date  date,
  is_active     boolean not null default true  -- show on site or not (e.g. switch-3 = false until launch)
);

-- Which older platform's games can run on a newer one (Switch 1 -> Switch 2, PS4 -> PS5)
create table platform_compatibility (
  host_platform_id  smallint references platforms(id),
  guest_platform_id smallint references platforms(id),
  note              text,
  primary key (host_platform_id, guest_platform_id)
);

-- ---------- 2. Lookups ------------------------------------------------
create table regions (
  code  text primary key,                    -- 'TH', 'ASIA', 'JP', 'US', 'EU', 'GLOBAL'
  name  text not null
);

-- How a release is sold. Add 'disc', 'steam-key' etc. for PS/PC later.
create table formats (
  code         text primary key,             -- 'full-cartridge','game-key-card','cartridge'(unverified),'code-in-box','digital','disc'
  name_th      text not null,
  is_physical  boolean not null,
  resellable   boolean not null              -- can the buyer sell it on?
);

create table genres (
  id       smallserial primary key,
  slug     text unique not null,             -- 'racing', 'rpg', 'shooter'
  name_th  text not null
);

create table companies (
  id    serial primary key,
  slug  text unique not null,
  name  text not null
);

create table stores (
  code      text primary key,                -- 'eshop-th', 'psn-th', 'steam-th', 'lazada', 'shopee'
  name      text not null,
  region    text references regions(code),
  currency  char(3) not null default 'THB'
);

-- Every fact points to a source. No source = not verified.
create table sources (
  id          serial primary key,
  url         text not null,
  title       text,
  publisher   text,                          -- 'Nintendo TH', 'Nintendo Everything', ...
  is_official boolean not null default false,
  checked_at  timestamptz not null default now()
);

-- ---------- 3. Games --------------------------------------------------
-- One row per game, independent of platform ("Hogwarts Legacy").
create table games (
  id            serial primary key,
  slug          text unique not null,
  title         text not null,
  title_th      text,
  description_th text,
  cover_url     text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table game_genres (
  game_id   int references games(id) on delete cascade,
  genre_id  smallint references genres(id),
  primary key (game_id, genre_id)
);

-- One row per game on one platform (and edition).
-- e.g. "Red Dead Redemption" on switch-1, and its "Switch 2 Edition" on switch-2.
create table releases (
  id                  serial primary key,
  game_id             int not null references games(id) on delete cascade,
  platform_id         smallint not null references platforms(id),
  edition_name        text,                  -- 'Nintendo Switch 2 Edition', 'Gold Edition', null = standard
  is_upgrade_edition  boolean not null default false,  -- true = Switch 2 Edition / PS5 upgrade of an older release
  base_release_id     int references releases(id),     -- the release it upgrades from
  publisher_id        int references companies(id),
  release_date_th     date,
  thai_language       text check (thai_language in ('full','subtitles','none','unknown')) default 'unknown',
  official_url        text,
  unique (game_id, platform_id, edition_name)
);

-- How a release is sold in each region (TH cartridge may be Game-Key while US is full cartridge).
create table release_formats (
  id           serial primary key,
  release_id   int not null references releases(id) on delete cascade,
  region       text not null references regions(code),
  format       text not null references formats(code),
  verified     boolean not null default false,
  source_id    int references sources(id),
  note         text,
  unique (release_id, region, format)
);

-- Upgrade packs (Switch 1 -> Switch 2 Edition, PS4 -> PS5 ...).
create table upgrade_packs (
  id                serial primary key,
  from_release_id   int not null references releases(id) on delete cascade,
  to_release_id     int not null references releases(id) on delete cascade,
  is_free           boolean not null default false,
  free_with         text,                    -- 'NSO + Expansion Pack'
  source_id         int references sources(id),
  unique (from_release_id, to_release_id)
);

-- ---------- 4. Prices (history, never overwrite) ---------------------
-- item = a release OR an upgrade pack
create table prices (
  id               bigserial primary key,
  release_id       int references releases(id) on delete cascade,
  upgrade_pack_id  int references upgrade_packs(id) on delete cascade,
  store            text not null references stores(code),
  format           text references formats(code),
  currency         char(3) not null default 'THB',
  amount           numeric(10,2) not null check (amount >= 0),
  regular_amount   numeric(10,2),            -- price before discount
  is_sale          boolean not null default false,
  sale_ends_at     timestamptz,
  captured_at      timestamptz not null default now(),
  source_id        int references sources(id),
  check ((release_id is null) <> (upgrade_pack_id is null))
);
create index prices_release_idx on prices (release_id, store, captured_at desc);
create index prices_upgrade_idx on prices (upgrade_pack_id, store, captured_at desc);

-- ---------- 5. Views for the website ---------------------------------
-- Latest price per item per store
create view latest_prices as
select distinct on (coalesce(release_id, 0), coalesce(upgrade_pack_id, 0), store)
       *
from prices
order by coalesce(release_id, 0), coalesce(upgrade_pack_id, 0), store, captured_at desc;

-- One row per release, ready for list pages (/switch-2 ...)
create view release_catalog as
select r.id              as release_id,
       g.slug            as game_slug,
       g.title,
       g.title_th,
       p.slug            as platform,
       r.edition_name,
       r.is_upgrade_edition,
       r.thai_language,
       r.release_date_th,
       c.name            as publisher,
       array_remove(array_agg(distinct ge.slug), null)                       as genres,
       array_remove(array_agg(distinct rf.format) filter (where rf.region in ('TH','ASIA')), null) as formats_th,
       bool_or(f.code = 'full-cartridge') filter (where rf.region in ('TH','ASIA')) as has_full_cartridge_th,
       bool_or(f.is_physical) filter (where rf.region in ('TH','ASIA'))            as has_physical_th
from releases r
join games g            on g.id = r.game_id
join platforms p        on p.id = r.platform_id
left join companies c   on c.id = r.publisher_id
left join game_genres gg on gg.game_id = g.id
left join genres ge     on ge.id = gg.genre_id
left join release_formats rf on rf.release_id = r.id
left join formats f     on f.code = rf.format
group by r.id, g.id, p.id, c.id;

-- ---------- 6. updated_at trigger ------------------------------------
create function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger games_updated_at before update on games
  for each row execute function set_updated_at();

-- ---------- 7. Row Level Security: anyone can read, only admins write -
-- Admins = rows in this table (user ids from Supabase Auth).
create table admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid())
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'platform_families','platforms','platform_compatibility','regions','formats',
    'genres','companies','stores','sources','games','game_genres','releases',
    'release_formats','upgrade_packs','prices']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "public read" on %I for select using (true)', t);
    execute format('create policy "admin write" on %I for all using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

alter table admins enable row level security;
create policy "admin read" on admins for select using (is_admin());

-- Views run with the caller's rights so RLS still applies
alter view latest_prices   set (security_invoker = on);
alter view release_catalog set (security_invoker = on);
