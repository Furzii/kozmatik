-- =====================================================================
-- Kozmatik - Test kurulumu (ad-hoc iOS) altyapısı
-- Derleme makinesi IPA'yı 'kozmatik-adhoc' kovasına, gizli yükleme anahtarıyla
-- adlandırılmış klasöre yükler ve sonucu private.builds tablosuna yazar.
-- Anahtar depoda tutulmaz: kurulumdan sonra SQL Editor'de şu satırı kendi anahtarınla çalıştır:
--   insert into private.build_config (upload_token) values ('GIZLI_ANAHTAR');
-- Aynı değer GitHub'da KOZMATIK_UPLOAD_TOKEN secret'ı olarak durur.
-- =====================================================================

insert into storage.buckets (id, name, public) values ('kozmatik-adhoc', 'kozmatik-adhoc', true)
on conflict (id) do nothing;

create schema if not exists private;
revoke all on schema private from anon, authenticated, public;

create table private.build_config (id boolean primary key default true check (id), upload_token text not null);

create table private.builds (
  id bigint generated always as identity primary key,
  run text,
  status text not null,
  detail text,
  created_at timestamptz not null default now()
);

create or replace function public.adhoc_token_ok(p_token text)
returns boolean language sql stable security definer set search_path = private as $$
  select exists (select 1 from private.build_config where upload_token = p_token);
$$;

create policy "derleme makinesi ipa yükler" on storage.objects for insert to anon
  with check (bucket_id = 'kozmatik-adhoc' and public.adhoc_token_ok((storage.foldername(name))[1]));
create policy "derleme makinesi ipa günceller" on storage.objects for update to anon
  using (bucket_id = 'kozmatik-adhoc' and public.adhoc_token_ok((storage.foldername(name))[1]))
  with check (bucket_id = 'kozmatik-adhoc' and public.adhoc_token_ok((storage.foldername(name))[1]));
create policy "derleme makinesi ipa okur" on storage.objects for select to anon
  using (bucket_id = 'kozmatik-adhoc' and public.adhoc_token_ok((storage.foldername(name))[1]));

create or replace function public.kozmatik_build_report(p_token text, p_run text, p_status text, p_detail text)
returns void language plpgsql security definer set search_path = private as $$
begin
  if not public.adhoc_token_ok(p_token) then
    raise exception 'geçersiz anahtar';
  end if;
  insert into private.builds (run, status, detail) values (p_run, p_status, left(p_detail, 60000));
end $$;
revoke execute on function public.kozmatik_build_report(text, text, text, text) from public;
grant execute on function public.kozmatik_build_report(text, text, text, text) to anon;
