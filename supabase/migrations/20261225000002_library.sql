-- One person's library. Record ids are made in the browser, so they are unique per owner, not globally.
-- look_id values may name a starter look that ships with the app, or a look deleted later, so they are not foreign keys.
create table public.user_settings (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  active_profile_id text check (char_length(active_profile_id) <= 120),
  liked_colors text[] not null default '{}', avoided_colors text[] not null default '{}',
  fits text[] not null default '{}', fabrics text[] not null default '{}', occasions text[] not null default '{}',
  notes text not null default '' check (char_length(notes) <= 4000),
  style_reset_at timestamptz,
  collection_order text[] not null default '{}',
  -- Recent wardrobe combinations and what was last chosen per garment.
  recent jsonb not null default '[]' check (jsonb_typeof(recent) = 'array'),
  fit_memory jsonb not null default '{}' check (jsonb_typeof(fit_memory) = 'object'),
  updated_at timestamptz not null default now(),
  rev bigint not null default 0
);
create table public.favorites (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  garment_id text not null check (char_length(garment_id) <= 120),
  position integer not null,
  primary key (user_id, garment_id)
);

create table public.body_profiles (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id text not null check (char_length(id) between 1 and 120),
  name text not null check (char_length(name) <= 300), silhouette text not null, finish text not null,
  updated_at timestamptz not null, rev bigint not null default 0,
  primary key (user_id, id)
);
create table public.body_measurements (
  user_id uuid not null, profile_id text not null,
  key text not null check (key in ('height','weight','shoulder','chest','waist','hip','arm','leg','inseam','torso','thigh','calf','neck','shoe','proportion')),
  value double precision not null check (value between 0 and 300),
  -- true when the person typed it, false when it was estimated
  overridden boolean not null default false,
  primary key (user_id, profile_id, key),
  foreign key (user_id, profile_id) references public.body_profiles (user_id, id) on delete cascade
);

create table public.outfits (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id text not null check (char_length(id) between 1 and 120),
  number integer not null check (number >= 0), name text not null check (char_length(name) <= 300), note text check (char_length(note) <= 4000),
  pose text not null, appearance text not null, tags text[] not null default '{}', occasions text[] not null default '{}',
  scene text, lighting jsonb not null, camera jsonb, body_profile_id text,
  thumb_path text, favorite boolean not null default false, source jsonb,
  created_at timestamptz not null, updated_at timestamptz not null, rev bigint not null default 0,
  primary key (user_id, id),
  foreign key (user_id, thumb_path) references public.media (user_id, path) on delete set null (thumb_path)
);
create index outfits_thumb on public.outfits (user_id, thumb_path) where thumb_path is not null;
create table public.outfit_items (
  user_id uuid not null, outfit_id text not null, position smallint not null check (position between 0 and 19),
  garment_id text not null, color_id text not null, hex text check (hex ~ '^#[0-9a-fA-F]{6}$'),
  fabric text not null, fit text not null, controls jsonb not null default '{}', size text, locked boolean, closet_item_id text,
  primary key (user_id, outfit_id, position),
  foreign key (user_id, outfit_id) references public.outfits (user_id, id) on delete cascade
);
create index outfit_items_garment on public.outfit_items (user_id, garment_id);

-- Snapshots: versions the person named, and copies that lost a conflict. outfit_id may be a look that was never saved.
create table public.outfit_versions (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id text not null check (char_length(id) between 1 and 160),
  outfit_id text not null, label text not null check (char_length(label) <= 300), outfit jsonb not null,
  created_at timestamptz not null, updated_at timestamptz not null, rev bigint not null default 0,
  primary key (user_id, id)
);
create index outfit_versions_outfit on public.outfit_versions (user_id, outfit_id, created_at desc);
-- The same for every other kind of record.
create table public.record_versions (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  kind text not null, record_id text not null, record_at timestamptz not null, data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, record_id, record_at)
);

create table public.collections (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id text not null check (char_length(id) between 1 and 120),
  name text not null check (char_length(name) <= 300), note text check (char_length(note) <= 4000), cover_look_id text, cover_path text,
  created_at timestamptz not null, updated_at timestamptz not null, rev bigint not null default 0,
  primary key (user_id, id),
  foreign key (user_id, cover_path) references public.media (user_id, path) on delete set null (cover_path)
);
create index collections_cover on public.collections (user_id, cover_path) where cover_path is not null;
create table public.collection_items (
  user_id uuid not null, collection_id text not null, position integer not null, look_id text not null,
  primary key (user_id, collection_id, position),
  foreign key (user_id, collection_id) references public.collections (user_id, id) on delete cascade
);
create index collection_items_look on public.collection_items (user_id, look_id);

create table public.closet_items (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id text not null check (char_length(id) between 1 and 120),
  name text not null check (char_length(name) <= 300),
  slot text not null check (slot in ('outerwear', 'top', 'bottom', 'shoes', 'accessory')), type text not null,
  colors text[] not null default '{}', fabric text, fit text, season text[] not null default '{}', occasions text[] not null default '{}',
  brand text, size text, garment_id text, image_path text, price_php double precision check (price_php >= 0), purchased_at text,
  worn text[] not null default '{}', laundry text not null check (laundry in ('clean', 'worn', 'washing')),
  favorite boolean not null default false, notes text check (char_length(notes) <= 4000),
  created_at timestamptz not null, updated_at timestamptz not null, rev bigint not null default 0,
  primary key (user_id, id),
  foreign key (user_id, image_path) references public.media (user_id, path) on delete set null (image_path)
);
create index closet_items_slot on public.closet_items (user_id, slot);
create index closet_items_image on public.closet_items (user_id, image_path) where image_path is not null;

create table public.wishlist_items (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id text not null check (char_length(id) between 1 and 120),
  name text not null check (char_length(name) <= 300),
  slot text not null check (slot in ('outerwear', 'top', 'bottom', 'shoes', 'accessory')), type text not null,
  color text, garment_id text, note text check (char_length(note) <= 4000), bought boolean not null default false,
  created_at timestamptz not null, updated_at timestamptz not null, rev bigint not null default 0,
  primary key (user_id, id)
);
-- A link and price the person typed in. Never fetched or guessed.
create table public.product_references (
  user_id uuid not null, wishlist_id text not null,
  url text check (url ~* '^https?://' and char_length(url) <= 2000), price_php double precision check (price_php >= 0),
  primary key (user_id, wishlist_id),
  foreign key (user_id, wishlist_id) references public.wishlist_items (user_id, id) on delete cascade
);

create table public.calendar_entries (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id text not null check (char_length(id) between 1 and 120),
  date date not null, look_id text not null, occasion text, note text check (char_length(note) <= 4000), worn boolean not null default false,
  updated_at timestamptz not null, rev bigint not null default 0,
  primary key (user_id, id)
);
create index calendar_entries_date on public.calendar_entries (user_id, date);

create table public.wear_events (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  id text not null check (char_length(id) between 1 and 120),
  date date not null, look_id text, closet_item_ids text[] not null default '{}', garment_ids text[] not null default '{}',
  created_at timestamptz not null, updated_at timestamptz not null, rev bigint not null default 0,
  primary key (user_id, id)
);
create index wear_events_date on public.wear_events (user_id, date);

-- What the person liked or dismissed. "cleared" remembers that they took it back.
create table public.taste_events (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  look_id text not null check (char_length(look_id) between 1 and 120),
  verdict text not null check (verdict in ('liked', 'dismissed', 'cleared')), outfit jsonb,
  updated_at timestamptz not null, rev bigint not null default 0,
  primary key (user_id, look_id),
  check (verdict = 'cleared' or outfit is not null)
);

-- Deletions, so that another device does not bring a record back.
create table public.tombstones (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  record_id text not null check (char_length(record_id) between 1 and 160),
  updated_at timestamptz not null, rev bigint not null default 0,
  primary key (user_id, record_id)
);

do $$
declare t text;
begin
  foreach t in array array['user_settings','body_profiles','outfits','outfit_versions','collections','closet_items','wishlist_items','calendar_entries','wear_events','taste_events','tombstones'] loop
    execute format('create trigger a_touch before update on public.%I for each row execute function app_private.touch_updated_at()', t);
    execute format('create trigger b_rev before insert or update on public.%I for each row execute function app_private.next_rev()', t);
    execute format('create index %I on public.%I (user_id, rev)', t || '_rev', t);
  end loop;
end $$;

-- Each account starts with an identity, settings and a counter.
create function app_private.new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  -- Before the counter exists, so untouched settings keep number 0 and never count as a change.
  insert into public.user_settings (user_id) values (new.id) on conflict do nothing;
  insert into public.sync_state (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger forme_new_user after insert on auth.users for each row execute function app_private.new_user();
insert into public.profiles (user_id) select id from auth.users on conflict do nothing;
insert into public.user_settings (user_id) select id from auth.users on conflict do nothing;
insert into public.sync_state (user_id) select id from auth.users on conflict do nothing;
