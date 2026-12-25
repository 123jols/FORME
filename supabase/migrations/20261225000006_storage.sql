-- One private bucket. Files are uploaded by the server only, after checking and re-encoding, and are read through short signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('private-media', 'private-media', false, 12582912, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy forme_read_own_media on storage.objects for select to authenticated
  using (bucket_id = 'private-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
