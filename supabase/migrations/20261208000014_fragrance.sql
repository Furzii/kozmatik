-- =====================================================================
-- Kozmatik - Parfüm notaları, koku ailesi ve benzer koku önerisi
-- =====================================================================

alter table public.products
  add column notes_top text[] not null default '{}',
  add column notes_heart text[] not null default '{}',
  add column notes_base text[] not null default '{}',
  add column fragrance_family text check (fragrance_family in ('ciceksi', 'odunsu', 'amber', 'taze', 'gurme', 'aromatik', 'meyveli'));

create index products_notes_idx on public.products using gin ((notes_top || notes_heart || notes_base));

-- Notaları küçük harfe çevir ve boşlukları temizle (arama ve benzerlik tutarlı olsun)
create or replace function public.normalize_notes()
returns trigger language plpgsql set search_path = public as $$
begin
  new.notes_top := array(select distinct trim(lower(n)) from unnest(new.notes_top) n where trim(n) <> '');
  new.notes_heart := array(select distinct trim(lower(n)) from unnest(new.notes_heart) n where trim(n) <> '');
  new.notes_base := array(select distinct trim(lower(n)) from unnest(new.notes_base) n where trim(n) <> '');
  return new;
end $$;
create trigger products_normalize_notes before insert or update of notes_top, notes_heart, notes_base on public.products
  for each row execute function public.normalize_notes();

-- Benzer kokular: ortak nota oranı (Jaccard) + aynı koku ailesi bonusu
create or replace function public.similar_fragrances(p_product_id uuid, p_limit integer default 8)
returns table (id uuid, score numeric, shared text[])
language sql stable security invoker set search_path = public as $$
  with me as (
    select notes_top || notes_heart || notes_base as notes, fragrance_family as fam from public.products where id = p_product_id
  )
  select p.id,
         round((cardinality(array(select unnest(p.notes_top || p.notes_heart || p.notes_base) intersect select unnest(me.notes)))::numeric
                / nullif(cardinality(array(select unnest(p.notes_top || p.notes_heart || p.notes_base) union select unnest(me.notes))), 0))
               + case when p.fragrance_family is not null and p.fragrance_family = me.fam then 0.15 else 0 end, 3) as score,
         array(select unnest(p.notes_top || p.notes_heart || p.notes_base) intersect select unnest(me.notes)) as shared
    from public.products p, me
   where p.id <> p_product_id and p.is_active
     and cardinality(me.notes) > 0
     and (p.notes_top || p.notes_heart || p.notes_base) && me.notes
   order by score desc
   limit least(greatest(p_limit, 1), 20);
$$;

-- Bir notayı içeren ürünler
create or replace function public.products_with_note(p_note text)
returns setof uuid
language sql stable security invoker set search_path = public as $$
  select id from public.products
   where is_active and (notes_top || notes_heart || notes_base) @> array[trim(lower(p_note))]
   limit 50;
$$;
