-- What the rack learned since: ordered and wished things, the shop's product, points on the photo, the photo as cloth, measures; what the mannequin wears now.
alter table public.closet_items
  -- Missing means owned.
  add column status text check (status in ('owned', 'want', 'considering', 'ordered', 'delivered', 'returned', 'unavailable', 'archived')),
  add column in_bag boolean,
  add column sample text check (char_length(sample) between 1 and 60),
  add column rack_category text check (rack_category in ('shirts', 'pants', 'hoodies', 'jackets', 'shorts', 'dresses', 'shoes', 'accessories')),
  -- Without their pictures: those are closet_images rows, so that they belong to the same person and go when the piece goes.
  add column product jsonb check (jsonb_typeof(product) = 'object'),
  add column photo_cloth jsonb check (jsonb_typeof(photo_cloth) = 'object'),
  add column photo_marks jsonb check (jsonb_typeof(photo_marks) = 'object'),
  add column measures jsonb check (jsonb_typeof(measures) = 'object');

alter table public.closet_images drop constraint closet_images_role_check;
alter table public.closet_images add constraint closet_images_role_check
  check (role in ('original', 'front', 'back', 'left', 'right', 'detail', 'label', 'print', 'cloth') or role ~ '^product:[0-9]{1,2}$' or (role ~ '^variant(-print)?:.' and char_length(role) <= 140));

alter table public.outfits add column view text check (view in ('front', 'threequarter', 'side', 'back'));
alter table public.wardrobe_layouts add column preferred jsonb check (jsonb_typeof(preferred) = 'object');
-- The outfit on the mannequin, saved or not.
alter table public.user_settings add column wearing jsonb check (jsonb_typeof(wearing) = 'object');

-- A garment "photo-<id>" is made from its owner's own photograph. Nobody else has the picture, so it never enters a public look.
create or replace function app_private.is_public_outfit(o jsonb) returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(o) = 'object' and jsonb_typeof(o -> 'items') = 'array'
    and o - array['id','number','name','items','pose','appearance','tags','occasions','createdAt','updatedAt'] = '{}'::jsonb
    and not exists (select 1 from jsonb_array_elements(o -> 'items') i
      where i - array['garmentId','colorId','hex','fabric','fit','controls'] <> '{}'::jsonb or coalesce(i ->> 'garmentId', '') like 'photo-%')
$$;
