-- Background jobs, imports, rendered images, private links, rate limits.
create table public.generation_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (user_id) on delete cascade,
  -- Hash of a random cookie, for people without an account.
  guest_key text,
  kind text not null check (char_length(kind) <= 60), provider text not null check (char_length(provider) <= 60),
  state text not null default 'queued'
    check (state in ('queued','analyzing','identifying','matching','preparing','rendering','completed','failed','cancelled')),
  -- null unless it is really measured
  progress real check (progress between 0 and 1),
  input jsonb not null default '{}', result jsonb, error text check (char_length(error) <= 500),
  attempts smallint not null default 0, max_attempts smallint not null default 3 check (max_attempts between 1 and 10),
  timeout_sec integer not null default 60 check (timeout_sec between 1 and 900),
  run_after timestamptz not null default now(), lock_token uuid, locked_until timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (num_nonnulls(user_id, guest_key) = 1)
);
create index generation_jobs_user on public.generation_jobs (user_id, created_at desc);
create index generation_jobs_guest on public.generation_jobs (guest_key) where guest_key is not null;
create index generation_jobs_due on public.generation_jobs (run_after) where state = 'queued';
create index generation_jobs_locked on public.generation_jobs (locked_until) where locked_until is not null;
create trigger touch before update on public.generation_jobs for each row execute function app_private.touch_updated_at();

create table public.inspiration_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  source text not null check (source in ('link', 'upload', 'camera', 'video', 'text')),
  url text check (url ~* '^https://' and char_length(url) <= 2000), creator text check (char_length(creator) <= 300),
  description text check (char_length(description) <= 4000),
  media_id uuid references public.media (id) on delete set null,
  job_id uuid references public.generation_jobs (id) on delete set null,
  detected jsonb not null default '[]', outfit_id text,
  created_at timestamptz not null default now()
);
create index inspiration_imports_user on public.inspiration_imports (user_id, created_at desc);
create index inspiration_imports_media on public.inspiration_imports (media_id);
create index inspiration_imports_job on public.inspiration_imports (job_id);

create table public.rendered_images (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  media_id uuid not null unique references public.media (id) on delete cascade,
  job_id uuid references public.generation_jobs (id) on delete set null,
  outfit_id text, created_at timestamptz not null default now()
);
create index rendered_images_user on public.rendered_images (user_id, created_at desc);
create index rendered_images_job on public.rendered_images (job_id);

-- Only a hash is kept, so a copy of the database does not open anybody's links.
create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  token_hash text not null unique,
  kind text not null check (kind in ('look', 'collection')), target_id text not null,
  expires_at timestamptz not null, revoked_at timestamptz, created_at timestamptz not null default now(),
  check (expires_at <= created_at + interval '91 days')
);
create index share_links_user on public.share_links (user_id, created_at desc);

create table app_private.rate_limits (
  key text primary key, hits integer not null, reset_at timestamptz not null
);
create index rate_limits_reset on app_private.rate_limits (reset_at);
create function app_private.hit_rate_limit(p_key text, p_window_sec integer) returns table (hits integer, reset_at timestamptz)
language sql security definer set search_path = '' as $$
  insert into app_private.rate_limits as r (key, hits, reset_at) values (p_key, 1, now() + make_interval(secs => p_window_sec))
  on conflict (key) do update set
    hits = case when r.reset_at <= now() then 1 else r.hits + 1 end,
    reset_at = case when r.reset_at <= now() then excluded.reset_at else r.reset_at end
  returning r.hits, r.reset_at
$$;
