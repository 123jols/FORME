-- Access rules. First take back everything, then grant exactly what the API roles need. Tables that only the server
-- writes (media, jobs, the sync counter) have no write grant at all.
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all tables in schema app_private from public, anon, authenticated;
revoke execute on all functions in schema app_private from public, anon, authenticated;
grant execute on function app_private.is_moderator(), app_private.can_see_person(uuid), app_private.post_stats(uuid[]), app_private.follow_counts(uuid) to anon, authenticated;
grant execute on function app_private.lock_sync(), app_private.is_public_outfit(jsonb), app_private.moderate(text, uuid, text, text) to authenticated;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;

  -- Private: the owner and nobody else, moderators included.
  foreach t in array array['user_settings','favorites','body_profiles','body_measurements','outfits','outfit_items','outfit_versions','record_versions',
    'collections','collection_items','closet_items','wishlist_items','product_references','calendar_entries','wear_events','taste_events','tombstones',
    'inspiration_imports','rendered_images'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy owner_only on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
  foreach t in array array['media', 'sync_state', 'generation_jobs'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy owner_reads on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
  foreach t in array array['materials', 'garments', 'garment_materials', 'garment_variants', 'garment_assets'] loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('create policy catalogue on public.%I for select to anon, authenticated using (true)', t);
  end loop;
end $$;

-- References to another table must belong to the same person.
create policy own_references on public.inspiration_imports as restrictive for all to authenticated using (true) with check (
  (media_id is null or exists (select 1 from public.media m where m.id = media_id)) and (job_id is null or exists (select 1 from public.generation_jobs j where j.id = job_id)));
create policy own_references on public.rendered_images as restrictive for all to authenticated using (true) with check (
  exists (select 1 from public.media m where m.id = media_id) and (job_id is null or exists (select 1 from public.generation_jobs j where j.id = job_id)));

grant select (id, user_id, kind, target_id, expires_at, revoked_at, created_at), insert (user_id, token_hash, kind, target_id, expires_at), update (revoked_at), delete
  on public.share_links to authenticated;
create policy owner_only on public.share_links for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Public identity
grant select on public.profiles to anon, authenticated;
grant update (handle, display_name, bio, is_public) on public.profiles to authenticated;
create policy read_profile on public.profiles for select to anon, authenticated
  using (user_id = (select auth.uid()) or (select app_private.is_moderator()) or app_private.can_see_person(user_id));
create policy edit_own on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Posts. status and published_at are not granted, so nobody can approve their own post.
grant select on public.posts to anon, authenticated;
grant insert (id, user_id, kind, title, caption, outfit_id, outfit, image_path, closes_at), update (title, caption), delete on public.posts to authenticated;
create policy read_post on public.posts for select to anon, authenticated using (
  user_id = (select auth.uid()) or (select app_private.is_moderator()) or (status = 'approved' and app_private.can_see_person(user_id)));
create policy write_own on public.posts for insert to authenticated with check (user_id = (select auth.uid()));
create policy edit_own on public.posts for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy delete_own on public.posts for delete to authenticated using (user_id = (select auth.uid()));

grant select on public.poll_options to anon, authenticated;
grant insert (id, post_id, position, label, outfit) on public.poll_options to authenticated;
create policy read_option on public.poll_options for select to anon, authenticated using (exists (select 1 from public.posts p where p.id = post_id));
create policy write_own on public.poll_options for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id and p.user_id = (select auth.uid()) and p.status = 'pending' and p.published_at is null));

grant select, insert (post_id, user_id, option_id), update (option_id), delete on public.poll_votes to authenticated;
create policy read_own on public.poll_votes for select to authenticated using (user_id = (select auth.uid()));
create policy vote on public.poll_votes for insert to authenticated with check (user_id = (select auth.uid())
  and exists (select 1 from public.posts p where p.id = post_id and p.status = 'approved' and (p.closes_at is null or p.closes_at > now())));
create policy change_vote on public.poll_votes for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid())
  and exists (select 1 from public.posts p where p.id = post_id and p.status = 'approved' and (p.closes_at is null or p.closes_at > now())));
create policy withdraw_vote on public.poll_votes for delete to authenticated using (user_id = (select auth.uid())
  and exists (select 1 from public.posts p where p.id = post_id and (p.closes_at is null or p.closes_at > now())));

do $$
declare t text;
begin
  foreach t in array array['post_likes', 'post_saves'] loop
    execute format('grant select, insert (post_id, user_id), delete on public.%I to authenticated', t);
    execute format('create policy read_own on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy add_own on public.%1$I for insert to authenticated with check (user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = %1$I.post_id and p.status = ''approved''))', t);
    execute format('create policy remove_own on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

grant select on public.comments to anon, authenticated;
grant insert (post_id, user_id, body), delete on public.comments to authenticated;
create policy read_comment on public.comments for select to anon, authenticated using (user_id = (select auth.uid()) or (select app_private.is_moderator())
  or (status = 'approved' and app_private.can_see_person(user_id) and exists (select 1 from public.posts p where p.id = post_id)));
create policy add_own on public.comments for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id and p.status = 'approved'));
-- The author of a comment, or of the post it stands under.
create policy remove on public.comments for delete to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.posts p where p.id = post_id and p.user_id = (select auth.uid())));

grant select, insert (follower_id, followee_id), delete on public.follows to authenticated;
create policy read_own on public.follows for select to authenticated using ((select auth.uid()) in (follower_id, followee_id));
create policy follow on public.follows for insert to authenticated with check (follower_id = (select auth.uid()) and app_private.can_see_person(followee_id));
create policy unfollow on public.follows for delete to authenticated using ((select auth.uid()) in (follower_id, followee_id));

grant select, insert (blocker_id, blocked_id), delete on public.blocks to authenticated;
create policy own on public.blocks for all to authenticated using (blocker_id = (select auth.uid())) with check (blocker_id = (select auth.uid()));

grant select, insert (reporter_id, post_id, comment_id, profile_id, reason, details) on public.reports to authenticated;
create policy read_report on public.reports for select to authenticated using (reporter_id = (select auth.uid()) or (select app_private.is_moderator()));
create policy report on public.reports for insert to authenticated with check (reporter_id = (select auth.uid()));

grant select, update (read_at), delete on public.notifications to authenticated;
create policy own on public.notifications for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
