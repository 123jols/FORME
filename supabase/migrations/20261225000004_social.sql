-- Everything public. Profiles, posts and comments wait for a moderator before anyone else can see them.
create table public.blocks (
  blocker_id uuid not null references public.profiles (user_id) on delete cascade,
  blocked_id uuid not null references public.profiles (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id), check (blocker_id <> blocked_id)
);
create index blocks_blocked on public.blocks (blocked_id);

create function app_private.can_see_person(p uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles x where x.user_id = p and x.is_public and x.review_status = 'approved')
    and not exists (select 1 from public.blocks b where (b.blocker_id = p and b.blocked_id = auth.uid()) or (b.blocker_id = auth.uid() and b.blocked_id = p))
$$;

create table public.follows (
  follower_id uuid not null references public.profiles (user_id) on delete cascade,
  followee_id uuid not null references public.profiles (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id), check (follower_id <> followee_id)
);
create index follows_followee on public.follows (followee_id);

-- An allow list, so a field added to outfits later stays private until someone decides otherwise. It also holds for direct database access.
create function app_private.is_public_outfit(o jsonb) returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(o) = 'object' and jsonb_typeof(o -> 'items') = 'array'
    and o - array['id','number','name','items','pose','appearance','tags','occasions','createdAt','updatedAt'] = '{}'::jsonb
    and not exists (select 1 from jsonb_array_elements(o -> 'items') i where i - array['garmentId','colorId','hex','fabric','fit','controls'] <> '{}'::jsonb)
$$;

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  kind text not null default 'look' check (kind in ('look', 'poll')),
  title text not null check (char_length(title) between 1 and 120), caption text not null default '' check (char_length(caption) <= 1000),
  outfit_id text,
  outfit jsonb check (app_private.is_public_outfit(outfit)),
  image_path text, closes_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'hidden')),
  published_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (user_id, image_path) references public.media (user_id, path) on delete set null (image_path),
  check (kind = 'poll' or outfit is not null)
);
create index posts_feed on public.posts (published_at desc, id desc) where status = 'approved';
create index posts_queue on public.posts (created_at) where status = 'pending';
create index posts_user on public.posts (user_id, created_at desc);
create index posts_image on public.posts (user_id, image_path) where image_path is not null;

create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  position smallint not null check (position between 0 and 3), label text not null check (char_length(label) between 1 and 60),
  outfit jsonb not null check (app_private.is_public_outfit(outfit)),
  unique (post_id, position), unique (id, post_id)
);
create table public.poll_votes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  option_id uuid not null, created_at timestamptz not null default now(),
  primary key (post_id, user_id),
  foreign key (option_id, post_id) references public.poll_options (id, post_id) on delete cascade
);
create index poll_votes_option on public.poll_votes (option_id, post_id);
create index poll_votes_user on public.poll_votes (user_id);

create table public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  created_at timestamptz not null default now(), primary key (post_id, user_id)
);
create index post_likes_user on public.post_likes (user_id, created_at desc);
create table public.post_saves (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  created_at timestamptz not null default now(), primary key (post_id, user_id)
);
create index post_saves_user on public.post_saves (user_id, created_at desc);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'hidden')),
  created_at timestamptz not null default now()
);
create index comments_post on public.comments (post_id, created_at);
create index comments_user on public.comments (user_id);
create index comments_queue on public.comments (created_at) where status = 'pending';

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (user_id) on delete cascade,
  post_id uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  profile_id uuid references public.profiles (user_id) on delete cascade,
  reason text not null check (reason in ('spam', 'harassment', 'nudity', 'hate', 'privacy', 'copyright', 'other')),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, comment_id, profile_id) = 1),
  unique nulls not distinct (reporter_id, post_id, comment_id, profile_id)
);
create index reports_open on public.reports (created_at) where status = 'open';
create index reports_post on public.reports (post_id);
create index reports_comment on public.reports (comment_id);
create index reports_profile on public.reports (profile_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  kind text not null check (kind in ('like', 'comment', 'follow', 'post_approved', 'post_rejected', 'post_hidden')),
  actor_id uuid references public.profiles (user_id) on delete cascade,
  post_id uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  read_at timestamptz, created_at timestamptz not null default now(),
  unique nulls not distinct (user_id, kind, actor_id, post_id, comment_id)
);
create index notifications_user on public.notifications (user_id, created_at desc);
create index notifications_actor on public.notifications (actor_id);
create index notifications_post on public.notifications (post_id);
create index notifications_comment on public.notifications (comment_id);

create table app_private.moderation_actions (
  id bigint generated always as identity primary key,
  moderator_id uuid references auth.users (id) on delete set null,
  target text not null, target_id uuid not null, action text not null, note text, created_at timestamptz not null default now()
);

-- Edited text goes back to the queue.
create function app_private.review_profile() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.handle, new.display_name, new.bio) is distinct from (old.handle, old.display_name, old.bio) then new.review_status := 'pending'; end if;
  return new;
end $$;
create trigger review before update on public.profiles for each row execute function app_private.review_profile();
create function app_private.review_post() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.title, new.caption) is distinct from (old.title, old.caption) and old.status = 'approved' then new.status := 'pending'; end if;
  return new;
end $$;
create trigger review before update on public.posts for each row execute function app_private.review_post();
create trigger touch before update on public.posts for each row execute function app_private.touch_updated_at();

create function app_private.after_block() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows where (follower_id, followee_id) in ((new.blocker_id, new.blocked_id), (new.blocked_id, new.blocker_id));
  delete from public.notifications where user_id = new.blocker_id and actor_id = new.blocked_id;
  return new;
end $$;
create trigger after_block after insert on public.blocks for each row execute function app_private.after_block();

create function app_private.notify() returns trigger language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  if tg_table_name = 'follows' then
    insert into public.notifications (user_id, kind, actor_id) values (new.followee_id, 'follow', new.follower_id) on conflict do nothing;
  elsif tg_table_name = 'post_likes' then
    select p.user_id into owner from public.posts p where p.id = new.post_id;
    if owner <> new.user_id then
      insert into public.notifications (user_id, kind, actor_id, post_id) values (owner, 'like', new.user_id, new.post_id) on conflict do nothing;
    end if;
  elsif tg_table_name = 'comments' then
    if new.status = 'approved' and old.status is distinct from 'approved' then
      select p.user_id into owner from public.posts p where p.id = new.post_id;
      if owner <> new.user_id then
        insert into public.notifications (user_id, kind, actor_id, post_id, comment_id) values (owner, 'comment', new.user_id, new.post_id, new.id) on conflict do nothing;
      end if;
    end if;
  elsif tg_table_name = 'posts' then
    if new.status is distinct from old.status and new.status <> 'pending' then
      insert into public.notifications (user_id, kind, post_id) values (new.user_id, 'post_' || new.status, new.id)
        on conflict (user_id, kind, actor_id, post_id, comment_id) do update set created_at = now(), read_at = null;
    end if;
  end if;
  return new;
end $$;
create trigger notify after insert on public.follows for each row execute function app_private.notify();
create trigger notify after insert on public.post_likes for each row execute function app_private.notify();
create trigger notify after update on public.comments for each row execute function app_private.notify();
create trigger notify after update on public.posts for each row execute function app_private.notify();

-- Real totals, counted from rows. Private rows themselves stay invisible.
create function app_private.post_stats(p_ids uuid[]) returns table (post_id uuid, likes integer, comments integer, votes jsonb)
language sql stable security definer set search_path = '' as $$
  select p.id,
    (select count(*)::int from public.post_likes l where l.post_id = p.id),
    (select count(*)::int from public.comments c where c.post_id = p.id and c.status = 'approved'),
    (select coalesce(jsonb_object_agg(o.id, (select count(*) from public.poll_votes v where v.option_id = o.id)), '{}') from public.poll_options o where o.post_id = p.id)
  from public.posts p where p.id = any (p_ids) and (p.user_id = auth.uid() or (p.status = 'approved' and app_private.can_see_person(p.user_id)))
$$;
create function app_private.follow_counts(p uuid) returns table (followers integer, following integer)
language sql stable security definer set search_path = '' as $$
  select (select count(*)::int from public.follows f where f.followee_id = p), (select count(*)::int from public.follows f where f.follower_id = p)
  where p = auth.uid() or app_private.can_see_person(p)
$$;

create function app_private.moderate(p_target text, p_id uuid, p_action text, p_note text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s text := case p_action when 'approve' then 'approved' when 'reject' then 'rejected' when 'hide' then 'hidden' end; n integer := 0;
begin
  if not app_private.is_moderator() then raise exception 'not a moderator' using errcode = '42501'; end if;
  if (s is null) <> (p_target = 'report' and p_action = 'dismiss') then raise exception 'unknown action' using errcode = '22023'; end if;
  if p_target = 'report' then update public.reports set status = 'closed' where id = p_id;
  elsif p_target = 'post' then
    update public.posts set status = s, published_at = case when s = 'approved' then coalesce(published_at, now()) else published_at end where id = p_id;
  elsif p_target = 'comment' then update public.comments set status = s where id = p_id;
  elsif p_target = 'profile' then update public.profiles set review_status = case when s = 'approved' then s else 'hidden' end where user_id = p_id;
  else raise exception 'unknown target' using errcode = '22023'; end if;
  get diagnostics n = row_count;
  if n = 0 then return false; end if;
  if p_target <> 'report' then
    update public.reports set status = 'closed' where status = 'open'
      and case p_target when 'post' then post_id when 'comment' then comment_id else profile_id end = p_id;
  end if;
  insert into app_private.moderation_actions (moderator_id, target, target_id, action, note) values (auth.uid(), p_target, p_id, p_action, p_note);
  return true;
end $$;
