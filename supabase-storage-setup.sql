insert into storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
values (
    'material-images',
    'material-images',
    true,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
    if not exists (
        select 1
        from pg_policies
        where schemaname = 'storage'
          and tablename = 'objects'
          and policyname = 'hira_material_images_insert_own'
    ) then
        execute $policy$
            create policy hira_material_images_insert_own
            on storage.objects
            for insert
            to authenticated
            with check (
                bucket_id = 'material-images'
                and (storage.foldername(name))[1] = auth.uid()::text
            )
        $policy$;
    end if;

    if not exists (
        select 1
        from pg_policies
        where schemaname = 'storage'
          and tablename = 'objects'
          and policyname = 'hira_material_images_delete_own'
    ) then
        execute $policy$
            create policy hira_material_images_delete_own
            on storage.objects
            for delete
            to authenticated
            using (
                bucket_id = 'material-images'
                and (storage.foldername(name))[1] = auth.uid()::text
            )
        $policy$;
    end if;
end
$$;
