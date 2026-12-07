-- =====================================================================
-- Kozmatik - Faz 1 veritabanı şeması
-- Supabase (PostgreSQL 15+) için yazılmıştır.
-- =====================================================================

create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Enum tipleri
-- ---------------------------------------------------------------------
create type public.skin_type as enum ('kuru', 'yagli', 'karma', 'normal', 'hassas');
create type public.undertone as enum ('sicak', 'soguk', 'notr');
create type public.skin_tone as enum ('cok_acik', 'acik', 'orta', 'bugday', 'esmer', 'koyu');
create type public.hair_type as enum ('duz', 'dalgali', 'kivircik', 'kabarik');
create type public.user_role as enum ('user', 'admin');
create type public.size_unit as enum ('ml', 'g', 'adet');
create type public.review_status as enum ('published', 'pending', 'hidden');
create type public.list_kind as enum ('wishlist', 'favorites', 'custom');
create type public.consent_type as enum ('terms', 'health_data', 'marketing');

-- ---------------------------------------------------------------------
-- Yardımcı: updated_at alanını güncel tutar
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- =====================================================================
-- KULLANICI TARAFI
-- =====================================================================

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  username text unique check (username ~ '^[a-z0-9_.]{3,30}$'),
  avatar_url text,
  role public.user_role not null default 'user',
  skin_type public.skin_type,
  skin_tone public.skin_tone,
  undertone public.undertone,
  skin_concerns text[] not null default '{}',
  hair_type public.hair_type,
  prefers_vegan boolean not null default false,
  prefers_cruelty_free boolean not null default false,
  prefers_halal boolean not null default false,
  prefers_organic boolean not null default false,
  is_pregnant boolean not null default false,
  hide_unsuitable boolean not null default false,
  budget_max numeric(10, 2),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Rol alanını kullanıcı kendisi değiştiremez.
create or replace function public.protect_profile_role()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.role is distinct from old.role
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     and not public.is_admin() then
    raise exception 'Rol değiştirme yetkiniz yok';
  end if;
  return new;
end $$;

-- Admin kontrolü
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

create trigger profiles_protect_role before update on public.profiles
  for each row execute function public.protect_profile_role();

-- Alerjen sözlüğü (parfüm, paraben, alkol ...)
create table public.allergens (
  id smallint generated always as identity primary key,
  code text not null unique,
  name text not null,
  description text not null default '',
  sort_order smallint not null default 0
);

-- Kullanıcının alerjenleri (KVKK: özel nitelikli veri)
create table public.profile_allergens (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  allergen_id smallint not null references public.allergens (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, allergen_id)
);

-- KVKK açık rıza kayıtları (yalnızca eklenir, değiştirilmez)
create table public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  consent_type public.consent_type not null,
  granted boolean not null,
  text_version text not null,
  created_at timestamptz not null default now()
);
create index consents_user_idx on public.consents (user_id, consent_type, created_at desc);

-- =====================================================================
-- KATALOG
-- =====================================================================

create table public.categories (
  id smallint generated always as identity primary key,
  parent_id smallint references public.categories (id) on delete cascade,
  slug text not null unique,
  name text not null,
  icon text not null default 'sparkles-outline',
  sort_order smallint not null default 0
);

create table public.brands (
  id integer generated always as identity primary key,
  name text not null unique,
  slug text not null unique,
  logo_url text,
  is_local boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.ingredients (
  id integer generated always as identity primary key,
  inci_name text not null unique,
  common_name text,
  description text not null default '',
  comedogenic_rating smallint check (comedogenic_rating between 0 and 5)
);
create index ingredients_inci_trgm on public.ingredients using gin (inci_name extensions.gin_trgm_ops);

-- Hangi içerik hangi alerjen grubuna giriyor
create table public.ingredient_allergens (
  ingredient_id integer not null references public.ingredients (id) on delete cascade,
  allergen_id smallint not null references public.allergens (id) on delete cascade,
  primary key (ingredient_id, allergen_id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  brand_id integer not null references public.brands (id),
  category_id smallint not null references public.categories (id),
  name text not null,
  slug text not null unique,
  description text not null default '',
  barcode text unique,
  size_value numeric(10, 2),
  size_unit public.size_unit,
  image_urls text[] not null default '{}',
  is_vegan boolean not null default false,
  is_cruelty_free boolean not null default false,
  is_halal boolean not null default false,
  is_organic boolean not null default false,
  is_pregnancy_safe boolean,
  avg_rating numeric(3, 2) not null default 0,
  review_count integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_category_idx on public.products (category_id) where is_active;
create index products_brand_idx on public.products (brand_id);
create index products_name_trgm on public.products using gin (name extensions.gin_trgm_ops);

create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

create table public.product_ingredients (
  product_id uuid not null references public.products (id) on delete cascade,
  ingredient_id integer not null references public.ingredients (id),
  position smallint not null,
  primary key (product_id, ingredient_id)
);
create index product_ingredients_ingredient_idx on public.product_ingredients (ingredient_id);

create table public.product_shades (
  id integer generated always as identity primary key,
  product_id uuid not null references public.products (id) on delete cascade,
  name text not null,
  hex text check (hex ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order smallint not null default 0
);

-- =====================================================================
-- MAĞAZALAR VE FİYATLAR
-- =====================================================================

create table public.stores (
  id smallint generated always as identity primary key,
  name text not null unique,
  slug text not null unique,
  logo_url text,
  website text not null,
  brand_color text,
  is_active boolean not null default true
);

create table public.product_prices (
  id bigint generated always as identity primary key,
  product_id uuid not null references public.products (id) on delete cascade,
  store_id smallint not null references public.stores (id) on delete cascade,
  price numeric(10, 2) not null check (price > 0),
  old_price numeric(10, 2) check (old_price is null or old_price > 0),
  shipping_fee numeric(10, 2) not null default 0,
  url text not null,
  in_stock boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (product_id, store_id)
);
create index product_prices_product_idx on public.product_prices (product_id, price);

-- Fiyat geçmişi (Faz 2'deki grafik ve alarmlar için şimdiden tutulur)
create table public.price_history (
  id bigint generated always as identity primary key,
  product_id uuid not null references public.products (id) on delete cascade,
  store_id smallint not null references public.stores (id) on delete cascade,
  price numeric(10, 2) not null,
  recorded_at timestamptz not null default now()
);
create index price_history_idx on public.price_history (product_id, store_id, recorded_at desc);

create or replace function public.track_price_change()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.price is distinct from old.price then
    insert into public.price_history (product_id, store_id, price)
    values (new.product_id, new.store_id, new.price);
  end if;
  new.updated_at = now();
  return new;
end $$;

create trigger product_prices_track before insert or update on public.product_prices
  for each row execute function public.track_price_change();

-- =====================================================================
-- YORUMLAR
-- =====================================================================

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  title text not null default '' check (char_length(title) <= 120),
  body text not null check (char_length(body) between 10 and 3000),
  photo_urls text[] not null default '{}' check (cardinality(photo_urls) <= 5),
  reviewer_skin_type public.skin_type,
  shade_id integer references public.product_shades (id) on delete set null,
  helpful_count integer not null default 0,
  status public.review_status not null default 'published',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, user_id)
);
create index reviews_product_idx on public.reviews (product_id, created_at desc) where status = 'published';

create trigger reviews_updated_at before update on public.reviews
  for each row execute function public.set_updated_at();

-- Yorum yazılırken yorumcunun cilt tipi kaydedilir ("benim gibi cildi olanlar" filtresi için)
create or replace function public.review_snapshot_skin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    select skin_type into new.reviewer_skin_type from public.profiles where id = new.user_id;
    new.helpful_count = 0;
    new.status = 'published';
  end if;
  return new;
end $$;

create trigger reviews_snapshot before insert on public.reviews
  for each row execute function public.review_snapshot_skin();

-- Kullanıcı kendi yorumunun durumunu ve faydalı sayısını değiştiremez.
create or replace function public.protect_review_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if not public.is_admin()
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     and pg_trigger_depth() = 1 then
    new.status = old.status;
    new.helpful_count = old.helpful_count;
    new.user_id = old.user_id;
    new.product_id = old.product_id;
    new.reviewer_skin_type = old.reviewer_skin_type;
  end if;
  return new;
end $$;

create trigger reviews_protect before update on public.reviews
  for each row execute function public.protect_review_fields();

-- Ürünün ortalama puanı ve yorum sayısı
create or replace function public.refresh_product_rating()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pid uuid := coalesce(new.product_id, old.product_id);
begin
  update public.products p
     set avg_rating = coalesce(s.avg, 0), review_count = coalesce(s.cnt, 0)
    from (
      select round(avg(rating)::numeric, 2) as avg, count(*)::int as cnt
        from public.reviews where product_id = pid and status = 'published'
    ) s
   where p.id = pid;
  return null;
end $$;

create trigger reviews_rating after insert or update or delete on public.reviews
  for each row execute function public.refresh_product_rating();

create table public.review_votes (
  review_id uuid not null references public.reviews (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  is_helpful boolean not null,
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);

create or replace function public.refresh_review_helpful()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  rid uuid := coalesce(new.review_id, old.review_id);
begin
  update public.reviews
     set helpful_count = (select count(*) from public.review_votes where review_id = rid and is_helpful)
   where id = rid;
  return null;
end $$;

create trigger review_votes_count after insert or update or delete on public.review_votes
  for each row execute function public.refresh_review_helpful();

create table public.review_reports (
  id bigint generated always as identity primary key,
  review_id uuid not null references public.reviews (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 500),
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (review_id, reporter_id)
);

-- =====================================================================
-- LİSTELER (İstediklerim, Favorilerim, özel listeler)
-- =====================================================================

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.list_kind not null default 'custom',
  name text not null check (char_length(name) between 1 and 60),
  emoji text,
  is_public boolean not null default false,
  share_token text unique default encode(extensions.gen_random_bytes(12), 'hex'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Her kullanıcının tek bir "İstediklerim" ve tek bir "Favorilerim" listesi olur.
create unique index lists_one_default_per_kind on public.lists (user_id, kind) where kind <> 'custom';

create trigger lists_updated_at before update on public.lists
  for each row execute function public.set_updated_at();

create table public.list_items (
  list_id uuid not null references public.lists (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  priority smallint not null default 2 check (priority in (1, 2)), -- 1: çok istiyorum, 2: olsa iyi olur
  target_price numeric(10, 2) check (target_price is null or target_price > 0),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  primary key (list_id, product_id)
);
create index list_items_product_idx on public.list_items (product_id);

-- =====================================================================
-- YENİ KULLANICI: profil ve varsayılan listeler
-- =====================================================================

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1), ''));

  insert into public.lists (user_id, kind, name, emoji) values
    (new.id, 'wishlist', 'İstediklerim', '💖'),
    (new.id, 'favorites', 'Favorilerim', '⭐');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- FONKSİYONLAR (uygulamanın çağırdığı RPC'ler)
-- =====================================================================

-- Bir ürünün, giriş yapmış kullanıcının alerjenleriyle çakışan içerikleri
create or replace function public.product_conflicts(p_product_id uuid)
returns table (allergen_code text, allergen_name text, ingredient_name text)
language sql stable security invoker set search_path = public as $$
  select a.code, a.name, i.inci_name
    from public.product_ingredients pi
    join public.ingredient_allergens ia on ia.ingredient_id = pi.ingredient_id
    join public.allergens a on a.id = ia.allergen_id
    join public.ingredients i on i.id = pi.ingredient_id
    join public.profile_allergens pa on pa.allergen_id = a.id and pa.profile_id = auth.uid()
   where pi.product_id = p_product_id
   order by a.sort_order, pi.position;
$$;

-- Ürün arama ve listeleme: en ucuz fiyat, mağaza sayısı ve kişisel uygunluk ile birlikte
create or replace function public.search_products(
  p_query text default null,
  p_category_id smallint default null,
  p_only_suitable boolean default false,
  p_vegan boolean default false,
  p_cruelty_free boolean default false,
  p_halal boolean default false,
  p_max_price numeric default null,
  p_sort text default 'relevance', -- relevance | price_asc | price_desc | rating | newest
  p_limit integer default 20,
  p_offset integer default 0,
  p_ids uuid[] default null -- listeler gibi belirli ürünleri getirmek için
)
returns table (
  id uuid,
  name text,
  brand_name text,
  category_id smallint,
  image_url text,
  avg_rating numeric,
  review_count integer,
  min_price numeric,
  max_price numeric,
  min_price_store text,
  store_count integer,
  is_suitable boolean,
  conflict_count integer
)
language sql stable security invoker set search_path = public, extensions as $$
  with q as (
    select nullif(trim(lower(p_query)), '') as term
  ),
  cats as (
    -- seçilen kategori ve alt kategorileri
    select c.id from public.categories c
     where p_category_id is null or c.id = p_category_id or c.parent_id = p_category_id
  ),
  base as (
    select p.*, b.name as brand_name,
           case when (select term from q) is null then 0
                else greatest(similarity(lower(p.name), (select term from q)),
                              similarity(lower(b.name || ' ' || p.name), (select term from q)))
           end as score
      from public.products p
      join public.brands b on b.id = p.brand_id
     where p.is_active
       and (p_ids is null or p.id = any (p_ids))
       and p.category_id in (select id from cats)
       and (not p_vegan or p.is_vegan)
       and (not p_cruelty_free or p.is_cruelty_free)
       and (not p_halal or p.is_halal)
       and (
         (select term from q) is null
         or lower(p.name) like '%' || (select term from q) || '%'
         or lower(b.name) like '%' || (select term from q) || '%'
         or similarity(lower(b.name || ' ' || p.name), (select term from q)) > 0.2
         or word_similarity((select term from q), lower(b.name || ' ' || p.name)) > 0.45
       )
  ),
  priced as (
    select bs.*,
           pr.min_price, pr.max_price, pr.store_count,
           (select s.name from public.product_prices pp2 join public.stores s on s.id = pp2.store_id
             where pp2.product_id = bs.id and pp2.in_stock
             order by pp2.price + pp2.shipping_fee, s.name limit 1) as min_price_store,
           (select count(distinct ia.allergen_id)::int
              from public.product_ingredients pi
              join public.ingredient_allergens ia on ia.ingredient_id = pi.ingredient_id
              join public.profile_allergens pa on pa.allergen_id = ia.allergen_id and pa.profile_id = auth.uid()
             where pi.product_id = bs.id) as conflict_count
      from base bs
      left join lateral (
        select min(pp.price) as min_price, max(pp.price) as max_price, count(*)::int as store_count
          from public.product_prices pp where pp.product_id = bs.id and pp.in_stock
      ) pr on true
  )
  select id, name, brand_name, category_id, image_urls[1], avg_rating, review_count,
         min_price, max_price, min_price_store, coalesce(store_count, 0),
         conflict_count = 0, conflict_count
    from priced
   where (not p_only_suitable or conflict_count = 0)
     and (p_max_price is null or min_price <= p_max_price)
   order by
     case when p_sort = 'price_asc' then min_price end asc nulls last,
     case when p_sort = 'price_desc' then min_price end desc nulls last,
     case when p_sort = 'rating' then avg_rating end desc,
     case when p_sort = 'newest' then created_at end desc,
     score desc, review_count desc, name
   limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0);
$$;

-- Bir ürünü kullanıcının "İstediklerim" veya "Favorilerim" listesine ekler/çıkarır
create or replace function public.toggle_default_list_item(p_product_id uuid, p_kind public.list_kind)
returns boolean -- true: eklendi, false: çıkarıldı
language plpgsql security invoker set search_path = public as $$
declare
  v_list uuid;
begin
  if p_kind = 'custom' then
    raise exception 'Bu fonksiyon yalnızca varsayılan listeler içindir';
  end if;
  select id into v_list from public.lists where user_id = auth.uid() and kind = p_kind;
  if v_list is null then
    insert into public.lists (user_id, kind, name, emoji)
    values (auth.uid(), p_kind,
            case p_kind when 'wishlist' then 'İstediklerim' else 'Favorilerim' end,
            case p_kind when 'wishlist' then '💖' else '⭐' end)
    returning id into v_list;
  end if;
  if exists (select 1 from public.list_items where list_id = v_list and product_id = p_product_id) then
    delete from public.list_items where list_id = v_list and product_id = p_product_id;
    return false;
  end if;
  insert into public.list_items (list_id, product_id) values (v_list, p_product_id);
  return true;
end $$;

-- KVKK: kullanıcının sağlık verisi rızasını geri çekmesi alerjen kayıtlarını siler
create or replace function public.withdraw_health_consent(p_text_version text)
returns void language plpgsql security invoker set search_path = public as $$
begin
  insert into public.consents (user_id, consent_type, granted, text_version)
  values (auth.uid(), 'health_data', false, p_text_version);
  delete from public.profile_allergens where profile_id = auth.uid();
  update public.profiles set is_pregnant = false where id = auth.uid();
end $$;

-- KVKK: kullanıcı hesabını ve tüm verilerini siler (yorumlar, listeler, alerjenler dahil)
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Giriş yapılmamış';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

-- Alerjen yalnızca geçerli sağlık verisi rızası varsa kaydedilebilir
create or replace function public.has_health_consent(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select granted from public.consents
     where user_id = p_user and consent_type = 'health_data'
     order by created_at desc, id desc limit 1
  ), false);
$$;

-- Yorumlarda gösterilecek herkese açık profil bilgileri (yalnızca isim, kullanıcı adı, avatar, cilt tipi)
create or replace function public.get_public_profiles(p_ids uuid[])
returns table (id uuid, display_name text, username text, avatar_url text, skin_type public.skin_type)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.username, p.avatar_url, p.skin_type
    from public.profiles p where p.id = any (p_ids) limit 100;
$$;

-- =====================================================================
-- SATIR DÜZEYİ GÜVENLİK (RLS)
-- =====================================================================

alter table public.profiles enable row level security;
alter table public.allergens enable row level security;
alter table public.profile_allergens enable row level security;
alter table public.consents enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.ingredients enable row level security;
alter table public.ingredient_allergens enable row level security;
alter table public.products enable row level security;
alter table public.product_ingredients enable row level security;
alter table public.product_shades enable row level security;
alter table public.stores enable row level security;
alter table public.product_prices enable row level security;
alter table public.price_history enable row level security;
alter table public.reviews enable row level security;
alter table public.review_votes enable row level security;
alter table public.review_reports enable row level security;
alter table public.lists enable row level security;
alter table public.list_items enable row level security;

-- Katalog: herkes okur, yalnızca admin yazar
do $$
declare t text;
begin
  foreach t in array array['allergens','categories','brands','ingredients','ingredient_allergens',
                           'products','product_ingredients','product_shades','stores',
                           'product_prices','price_history']
  loop
    execute format('create policy "%1$s herkese açık" on public.%1$I for select to anon, authenticated using (true)', t);
    execute format('create policy "%1$s admin yazar" on public.%1$I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- Profil: yalnızca sahibi (admin hepsini görür)
create policy "profil sahibi okur" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "profil sahibi günceller" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Alerjenler: yalnızca sahibi, ekleme için sağlık verisi rızası şart
create policy "alerjen sahibi okur" on public.profile_allergens for select to authenticated
  using (profile_id = auth.uid());
create policy "alerjen sahibi ekler" on public.profile_allergens for insert to authenticated
  with check (profile_id = auth.uid() and public.has_health_consent(auth.uid()));
create policy "alerjen sahibi siler" on public.profile_allergens for delete to authenticated
  using (profile_id = auth.uid());

-- Rızalar: sahibi ekler ve okur; değiştirme ve silme yok
create policy "rıza sahibi okur" on public.consents for select to authenticated
  using (user_id = auth.uid());
create policy "rıza sahibi ekler" on public.consents for insert to authenticated
  with check (user_id = auth.uid());

-- Yorumlar
create policy "yayındaki yorumlar herkese açık" on public.reviews for select to anon, authenticated
  using (status = 'published' or user_id = auth.uid() or public.is_admin());
create policy "kullanıcı yorum yazar" on public.reviews for insert to authenticated
  with check (user_id = auth.uid());
create policy "kullanıcı kendi yorumunu düzenler" on public.reviews for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy "kullanıcı kendi yorumunu siler" on public.reviews for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "oy sahibi okur" on public.review_votes for select to authenticated
  using (user_id = auth.uid());
create policy "oy sahibi ekler" on public.review_votes for insert to authenticated
  with check (user_id = auth.uid()
              and not exists (select 1 from public.reviews r where r.id = review_id and r.user_id = auth.uid()));
create policy "oy sahibi değiştirir" on public.review_votes for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "oy sahibi siler" on public.review_votes for delete to authenticated
  using (user_id = auth.uid());

create policy "şikâyet eden ekler" on public.review_reports for insert to authenticated
  with check (reporter_id = auth.uid());
create policy "admin şikâyetleri yönetir" on public.review_reports for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Listeler
create policy "liste sahibi veya herkese açık" on public.lists for select to anon, authenticated
  using (user_id = auth.uid() or is_public);
create policy "liste sahibi ekler" on public.lists for insert to authenticated
  with check (user_id = auth.uid());
create policy "liste sahibi günceller" on public.lists for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "liste sahibi siler" on public.lists for delete to authenticated
  using (user_id = auth.uid() and kind = 'custom');

create policy "liste öğeleri okunur" on public.list_items for select to anon, authenticated
  using (exists (select 1 from public.lists l where l.id = list_id and (l.user_id = auth.uid() or l.is_public)));
create policy "liste öğesi eklenir" on public.list_items for insert to authenticated
  with check (exists (select 1 from public.lists l where l.id = list_id and l.user_id = auth.uid()));
create policy "liste öğesi güncellenir" on public.list_items for update to authenticated
  using (exists (select 1 from public.lists l where l.id = list_id and l.user_id = auth.uid()))
  with check (exists (select 1 from public.lists l where l.id = list_id and l.user_id = auth.uid()));
create policy "liste öğesi silinir" on public.list_items for delete to authenticated
  using (exists (select 1 from public.lists l where l.id = list_id and l.user_id = auth.uid()));

-- Fonksiyon yetkileri
revoke execute on function public.withdraw_health_consent(text) from anon, public;
revoke execute on function public.toggle_default_list_item(uuid, public.list_kind) from anon, public;
grant execute on function public.withdraw_health_consent(text) to authenticated;
grant execute on function public.toggle_default_list_item(uuid, public.list_kind) to authenticated;
revoke execute on function public.delete_my_account() from anon, public;
grant execute on function public.delete_my_account() to authenticated;
-- Tetikleyici fonksiyonları doğrudan çağrılamaz
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.refresh_product_rating() from public, anon, authenticated;
revoke execute on function public.refresh_review_helpful() from public, anon, authenticated;
revoke execute on function public.review_snapshot_skin() from public, anon, authenticated;
revoke execute on function public.has_health_consent(uuid) from public, anon;
grant execute on function public.has_health_consent(uuid) to authenticated;
