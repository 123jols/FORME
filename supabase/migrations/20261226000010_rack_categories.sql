-- Blouses, jeans, skirts and bags have a place of their own on the rack.
alter table public.closet_items drop constraint closet_items_rack_category_check;
alter table public.closet_items add constraint closet_items_rack_category_check
  check (rack_category in ('shirts', 'blouses', 'pants', 'jeans', 'skirts', 'hoodies', 'jackets', 'shorts', 'dresses', 'shoes', 'bags', 'accessories'));
