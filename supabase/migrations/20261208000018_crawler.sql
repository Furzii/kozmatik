-- Mağaza sitelerinden ürün ve fiyat çekme (crawl) altyapısı.
-- "crawl" sunucu fonksiyonu her çalışmada mağazanın ürün haritasından (sitemap) birkaç sayfa okur.
create extension if not exists pg_cron;

-- Mağazadaki her ürün sayfası
create table public.store_listings (
  id bigint generated always as identity primary key,
  store_id smallint not null references public.stores (id) on delete cascade,
  url text not null unique,
  product_id uuid references public.products (id) on delete set null,
  last_crawled_at timestamptz,
  last_status text,               -- ok / skip:<neden> / error:<neden>
  fail_count smallint not null default 0,
  created_at timestamptz not null default now()
);
create index store_listings_queue_idx on public.store_listings (store_id, last_crawled_at nulls first);
alter table public.store_listings enable row level security;
create policy "listeleri admin görür" on public.store_listings for select to authenticated using (public.is_admin());

-- Mağaza başına çekme durumu
create table public.crawl_state (
  store_id smallint primary key references public.stores (id) on delete cascade,
  enabled boolean not null default true,
  sitemap_fetched_at timestamptz,
  last_run_at timestamptz,
  last_summary jsonb
);
alter table public.crawl_state enable row level security;
create policy "çekme durumunu admin görür" on public.crawl_state for select to authenticated using (public.is_admin());

insert into public.crawl_state (store_id) select id from public.stores where slug = 'gratis';

-- Hangi ürünler mağazadan geldi
alter table public.products add column source text not null default 'manual';
create index products_barcode_idx on public.products (barcode) where barcode is not null;

create or replace function public.crawl_bump_fail(p_id bigint)
returns void language sql security definer set search_path = public as $$
  update public.store_listings set fail_count = fail_count + 1 where id = p_id;
$$;
revoke execute on function public.crawl_bump_fail(bigint) from public, anon, authenticated;

-- Her 2 dakikada bir Gratis'ten bir parti sayfa oku
select cron.schedule(
  'crawl-gratis',
  '*/2 * * * *',
  $$ select net.http_post(
       url := 'https://eqlhulgaejapgikeeegr.supabase.co/functions/v1/crawl',
       body := '{"store":"gratis"}'::jsonb,
       headers := '{"Content-Type": "application/json"}'::jsonb,
       timeout_milliseconds := 120000
     ) $$
);
