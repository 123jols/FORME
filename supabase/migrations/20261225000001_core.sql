-- Accounts, private media, revision counter for sync, garment catalogue.
create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to anon, authenticated, service_role;

-- Public identity. Everything about a body lives in body_profiles, which nobody else can read.
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  handle text unique check (handle ~ '^[a-z0-9_]{3,24}$' and handle not in ('forme', 'admin', 'moderator', 'support', 'staff')),
  display_name text not null default '' check (char_length(display_name) <= 60),
  bio text not null default '' check (char_length(bio) <= 300),
  is_public boolean not null default false,
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not is_public or handle is not null)
);

-- Every write to a synced row takes the next number for its owner. The row lock makes one person's writes serial,
-- so a reader that holds the lock can never miss a change with a lower number.
create table public.sync_state (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  rev bigint not null default 0
);

create table app_private.moderators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create function app_private.is_moderator() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app_private.moderators m where m.user_id = auth.uid())
$$;

create function app_private.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin
  -- Synced rows bring their own time. Any other change must still count as newer than what devices already hold.
  if new.updated_at is not distinct from old.updated_at then
    new.updated_at := date_trunc('milliseconds', greatest(now(), old.updated_at + interval '1 millisecond'));
  end if;
  return new;
end $$;

create function app_private.next_rev() returns trigger language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  update public.sync_state s set rev = s.rev + 1 where s.user_id = new.user_id returning s.rev into n;
  -- No counter row means that the account is being deleted right now.
  new.rev := coalesce(n, new.rev, 0);
  return new;
end $$;

-- Serialises sync for the caller and returns the current number.
create function app_private.lock_sync() returns bigint language sql security definer set search_path = '' as $$
  select s.rev from public.sync_state s where s.user_id = auth.uid() for update
$$;

create trigger touch before update on public.profiles for each row execute function app_private.touch_updated_at();

-- Images. Rows are written only by the server, after the file was checked and re-encoded.
create table public.media (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  path text not null unique check (path like user_id::text || '/%' and char_length(path) <= 300),
  kind text not null check (kind in ('thumb', 'closet', 'cover', 'import', 'render', 'post')),
  -- The browser's key for the same image, which makes uploads repeatable without duplicates.
  client_key text check (char_length(client_key) <= 120),
  mime text not null check (mime in ('image/webp', 'image/jpeg', 'image/png')),
  bytes integer not null check (bytes > 0),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, path),
  unique (user_id, client_key)
);
create index media_user on public.media (user_id, created_at desc);
create index media_expiry on public.media (expires_at) where expires_at is not null;

-- Files whose rows are gone. Emptied right away and again by the cron job, so a storage outage leaves nothing behind.
create table app_private.media_trash (path text primary key, created_at timestamptz not null default now());
create function app_private.trash_media() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app_private.media_trash (path) values (old.path) on conflict do nothing;
  return old;
end $$;
create trigger trash after delete on public.media for each row execute function app_private.trash_media();

-- Catalogue, filled from public/assets/garments/manifest.json.
create table public.materials (id text primary key, name text not null);
create table public.garments (
  id text primary key check (char_length(id) <= 120),
  name text not null, label text not null,
  slot text not null check (slot in ('outerwear', 'top', 'bottom', 'shoes', 'accessory')),
  zone text, type text not null, default_fit text not null, default_color text not null,
  material_id text not null references public.materials (id),
  fits text[] not null, controls text[] not null, tags text[] not null,
  layer integer not null, warmth smallint not null check (warmth between 0 and 4), formality smallint not null check (formality between 0 and 4),
  breathable boolean not null, gsm real, estimate_php_min integer not null, estimate_php_max integer not null,
  updated_at timestamptz not null default now(),
  check (estimate_php_min <= estimate_php_max)
);
create index garments_slot on public.garments (slot);
create index garments_material on public.garments (material_id);
create table public.garment_materials (
  garment_id text not null references public.garments (id) on delete cascade,
  material_id text not null references public.materials (id),
  primary key (garment_id, material_id)
);
create index garment_materials_material on public.garment_materials (material_id);
create table public.garment_variants (
  garment_id text not null references public.garments (id) on delete cascade,
  color_id text not null, name text not null, hex text not null check (hex ~ '^#[0-9a-fA-F]{6}$'),
  primary key (garment_id, color_id)
);
create table public.garment_assets (
  garment_id text not null references public.garments (id) on delete cascade,
  kind text not null check (kind in ('glb', 'thumb')), path text not null,
  primary key (garment_id, kind)
);
