-- =====================================================================
-- Kozmatik - Dosya depolama (yorum fotoğrafları, avatarlar, ürün görselleri)
-- Dosya yolu kuralı: <kullanıcı-id>/<dosya-adı>
-- =====================================================================

insert into storage.buckets (id, name, public)
values ('review-photos', 'review-photos', true),
       ('avatars', 'avatars', true),
       ('product-images', 'product-images', true)
on conflict (id) do nothing;

create policy "kullanıcı kendi klasörüne yükler"
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('review-photos', 'avatars')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "kullanıcı kendi dosyasını siler"
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('review-photos', 'avatars')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "admin ürün görseli yönetir"
  on storage.objects for all to authenticated
  using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());
