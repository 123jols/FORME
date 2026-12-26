-- Local accounts only, after bootstrap.sql. Supabase confirms addresses and sends mail itself.
alter table auth.users add column email_confirmed_at timestamptz;
update auth.users set email_confirmed_at = created_at;
-- Links in mails. Only a hash of the token is stored.
create table auth.local_links (
  token_hash text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('email', 'recovery', 'exists')),
  created_at timestamptz not null default now(), expires_at timestamptz not null, used_at timestamptz
);
create index local_links_user on auth.local_links (user_id, kind, created_at desc);
