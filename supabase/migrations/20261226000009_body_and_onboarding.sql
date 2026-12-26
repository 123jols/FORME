-- The chosen mannequin and everything a body may carry, the styles a person picked, and where signup stopped.
alter table public.body_profiles
  add column model text check (model in ('female', 'male', 'neutral')),
  add column preferred_fit text check (char_length(preferred_fit) <= 40), add column pose text check (char_length(pose) <= 40),
  add column view text check (view in ('front', 'threequarter', 'side', 'back')),
  add column camera jsonb check (jsonb_typeof(camera) = 'object'), add column look_ids text[];
-- The app decides which measures exist; the schema checks them before they get here.
alter table public.body_measurements drop constraint body_measurements_key_check;
alter table public.body_measurements add constraint body_measurements_key_check check (key ~ '^[a-zA-Z]{1,40}$');
alter table public.user_settings
  add column styles jsonb check (jsonb_typeof(styles) = 'array'), add column custom_styles jsonb check (jsonb_typeof(custom_styles) = 'array'),
  -- Step, runway look and times. Never a name, address, password or measurement: the app keeps only the fields it knows.
  add column onboarding jsonb check (jsonb_typeof(onboarding) = 'object' and char_length(onboarding::text) <= 1000);
