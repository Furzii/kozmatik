-- =====================================================================
-- Kozmatik - Özel listeler, Çantam (ürün ömrü) ve paylaşılabilir hediye listesi
-- =====================================================================

-- Çantam için: ürünü ne zaman açtın, açıldıktan sonra kaç ay kullanılır, bitmek üzere mi
alter table public.list_items
  add column opened_at date,
  add column pao_months smallint check (pao_months between 1 and 60),
  add column running_low boolean not null default false;

-- Varsayılan listeleri (İstediklerim, Favorilerim, Çantam) aç/kapa
create or replace function public.toggle_default_list_item(p_product_id uuid, p_kind public.list_kind)
returns boolean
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
            case p_kind::text when 'wishlist' then 'İstediklerim' when 'favorites' then 'Favorilerim' else 'Çantam' end,
            case p_kind::text when 'wishlist' then '💖' when 'favorites' then '⭐' else '👜' end)
    returning id into v_list;
  end if;
  if exists (select 1 from public.list_items where list_id = v_list and product_id = p_product_id) then
    delete from public.list_items where list_id = v_list and product_id = p_product_id;
    return false;
  end if;
  insert into public.list_items (list_id, product_id, opened_at)
  values (v_list, p_product_id, case when p_kind::text = 'bag' then current_date end);
  return true;
end $$;

-- Hediye işaretleri: listeyi paylaşılan kişi "bunu ben alıyorum" der, liste sahibi görmez
create table public.gift_claims (
  list_id uuid not null,
  product_id uuid not null,
  claimer_name text not null check (char_length(claimer_name) between 1 and 40),
  claimed_at timestamptz not null default now(),
  primary key (list_id, product_id),
  foreign key (list_id, product_id) references public.list_items (list_id, product_id) on delete cascade
);
alter table public.gift_claims enable row level security;
-- Doğrudan erişim yok; yalnızca aşağıdaki fonksiyonlarla

-- Paylaşılan listeyi linkteki anahtarla getirir (giriş gerekmez)
create or replace function public.get_shared_list(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  l public.lists;
  v_owner boolean;
begin
  select * into l from public.lists where share_token = p_token and is_public;
  if l.id is null then
    return null;
  end if;
  v_owner := auth.uid() is not null and auth.uid() = l.user_id;
  return jsonb_build_object(
    'name', l.name,
    'emoji', l.emoji,
    'owner_name', (select display_name from public.profiles where id = l.user_id),
    'is_owner', v_owner,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'product_id', p.id,
               'name', p.name,
               'brand', b.name,
               'image_url', p.image_urls[1],
               'priority', li.priority,
               'min_price', best.price,
               'min_store', best.store,
               'min_url', best.url,
               'claimed', case when v_owner then null else gc.list_id is not null end,
               'claimer', case when v_owner then null else gc.claimer_name end
             ) order by li.priority, li.created_at)
        from public.list_items li
        join public.products p on p.id = li.product_id and p.is_active
        join public.brands b on b.id = p.brand_id
        left join public.gift_claims gc on gc.list_id = li.list_id and gc.product_id = li.product_id
        left join lateral (
          select pp.price, s.name as store, pp.url
            from public.product_prices pp join public.stores s on s.id = pp.store_id
           where pp.product_id = p.id and pp.in_stock
           order by pp.price + pp.shipping_fee limit 1
        ) best on true
       where li.list_id = l.id
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.claim_gift(p_token text, p_product_id uuid, p_name text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  l public.lists;
  v_rows int;
begin
  select * into l from public.lists where share_token = p_token and is_public;
  if l.id is null then raise exception 'Liste bulunamadı'; end if;
  if auth.uid() is not null and auth.uid() = l.user_id then raise exception 'Kendi listende işaretleme yapamazsın'; end if;
  insert into public.gift_claims (list_id, product_id, claimer_name)
  select l.id, p_product_id, left(trim(p_name), 40)
   where exists (select 1 from public.list_items where list_id = l.id and product_id = p_product_id)
  on conflict do nothing;
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end $$;

-- İşareti yalnızca aynı isimle işaretleyen kaldırabilir
create or replace function public.unclaim_gift(p_token text, p_product_id uuid, p_name text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  l public.lists;
  v_rows int;
begin
  select * into l from public.lists where share_token = p_token and is_public;
  if l.id is null then raise exception 'Liste bulunamadı'; end if;
  delete from public.gift_claims
   where list_id = l.id and product_id = p_product_id and lower(claimer_name) = lower(left(trim(p_name), 40));
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end $$;

grant execute on function public.get_shared_list(text) to anon, authenticated;
grant execute on function public.claim_gift(text, uuid, text) to anon, authenticated;
grant execute on function public.unclaim_gift(text, uuid, text) to anon, authenticated;

-- Paylaşım anahtarını yenile (link yayıldıysa eski linki geçersiz kılmak için)
create or replace function public.rotate_share_token(p_list_id uuid)
returns text
language plpgsql security invoker set search_path = public, extensions as $$
declare
  v text := encode(extensions.gen_random_bytes(12), 'hex');
begin
  update public.lists set share_token = v where id = p_list_id and user_id = auth.uid();
  if not found then raise exception 'Liste bulunamadı'; end if;
  return v;
end $$;
revoke execute on function public.rotate_share_token(uuid) from public, anon;
grant execute on function public.rotate_share_token(uuid) to authenticated;
