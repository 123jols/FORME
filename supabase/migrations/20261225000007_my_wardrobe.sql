-- My Wardrobe: the furniture, where each piece lies, its photographs and print, and six laundry states.
-- Wear history is wear_events and closet_items.worn. The 3D shapes of a piece follow from garment_id, colors and print, so they are not stored twice.
alter table public.closet_items drop constraint closet_items_laundry_check;
alter table public.closet_items
  add constraint closet_items_laundry_check check (laundry in ('clean', 'worn', 'laundry', 'washing', 'drying', 'ready')),
  add column laundry_at text check (char_length(laundry_at) <= 40),
  -- The person's own word for the kind of thing.
  add column category text check (char_length(category) <= 300),
  -- { unitId, index }: where it lies and where it belongs. Not a foreign key: until the furniture is changed for the first time, its units exist in the app only.
  add column place jsonb check (jsonb_typeof(place) = 'object'), add column home jsonb check (jsonb_typeof(home) = 'object'),
  -- Position of the print on the 3D shape. Its picture is the closet_images row with the role "print".
  add column print jsonb check (jsonb_typeof(print) = 'object'),
  add column pattern text check (char_length(pattern) <= 300), add column neckline text check (char_length(neckline) <= 300),
  add column sleeve text check (char_length(sleeve) <= 300), add column length text check (char_length(length) <= 300),
  add column details text[], add column image_hash text check (image_hash ~ '^[0-9a-f]{16}$');
create index closet_items_laundry on public.closet_items (user_id, laundry) where laundry <> 'clean';

-- Pictures besides the cutout: the photograph with its background, further views, and the extracted print.
create table public.closet_images (
  user_id uuid not null, item_id text not null,
  role text not null check (role in ('original', 'front', 'back', 'left', 'right', 'detail', 'label', 'print')),
  path text not null,
  primary key (user_id, item_id, role),
  foreign key (user_id, item_id) references public.closet_items (user_id, id) on delete cascade,
  foreign key (user_id, path) references public.media (user_id, path) on delete cascade
);
create index closet_images_path on public.closet_images (user_id, path);

create table public.wardrobe_layouts (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  finish text not null check (finish in ('white', 'oak', 'walnut', 'aluminium', 'graphite')),
  remind_after_days smallint check (remind_after_days between 1 and 60),
  updated_at timestamptz not null
);
create table public.storage_units (
  user_id uuid not null references public.wardrobe_layouts (user_id) on delete cascade,
  id text not null check (char_length(id) between 1 and 120), position integer not null,
  kind text not null check (kind in ('rail', 'drawer', 'shelf', 'cabinet', 'tray', 'bag', 'basket', 'favorites')),
  name text not null check (char_length(name) <= 300), sort_order double precision not null, capacity integer not null check (capacity between 1 and 500), sort text,
  primary key (user_id, id)
);

-- Two garments of one slot can be layered in an order the person chose.
alter table public.outfit_items add column layer real check (layer between 0 and 50);

do $$
declare t text;
begin
  foreach t in array array['closet_images', 'wardrobe_layouts', 'storage_units'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy owner_only on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;
