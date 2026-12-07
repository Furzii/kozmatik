-- =====================================================================
-- Kozmatik - Bulunamayan barkodlar
-- Kullanıcı katalogda olmayan bir ürünü okuttuğunda barkod kaydedilir.
-- Yönetim panelinde en çok istenen eksik ürünler listelenir.
-- =====================================================================

create table public.barcode_requests (
  barcode text not null check (barcode ~ '^[0-9]{6,14}$'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (barcode, user_id)
);
create index barcode_requests_barcode_idx on public.barcode_requests (barcode);

alter table public.barcode_requests enable row level security;

create policy "kullanıcı barkod bildirir" on public.barcode_requests for insert to authenticated
  with check (user_id = auth.uid());
create policy "kullanıcı kendi bildirimini görür" on public.barcode_requests for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy "admin barkod bildirimini siler" on public.barcode_requests for delete to authenticated
  using (public.is_admin());

-- Yönetim paneli için: katalogda hâlâ olmayan barkodlar, kaç kişinin istediğiyle
create or replace function public.missing_barcodes()
returns table (barcode text, request_count bigint, last_requested timestamptz)
language sql stable security invoker set search_path = public as $$
  select r.barcode, count(*), max(r.created_at)
    from public.barcode_requests r
   where not exists (select 1 from public.products p where p.barcode = r.barcode)
   group by r.barcode
   order by count(*) desc, max(r.created_at) desc
   limit 200;
$$;
revoke execute on function public.missing_barcodes() from public, anon;
grant execute on function public.missing_barcodes() to authenticated;
