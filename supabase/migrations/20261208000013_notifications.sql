-- =====================================================================
-- Kozmatik - Uygulama içi bildirimler
-- Beğeni, yorum, yeni takipçi, hedef fiyata düşen ürün, favori/istek listesinde indirim.
-- Bildirimler tetikleyicilerle oluşur; ileride telefona (push) gönderim de bu tablodan beslenecek.
-- =====================================================================

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('like', 'comment', 'follow', 'price_target', 'price_drop')),
  actor_id uuid references public.profiles (id) on delete cascade,
  post_id uuid references public.posts (id) on delete cascade,
  product_id uuid references public.products (id) on delete cascade,
  body text not null default '',
  read_at timestamptz,
  pushed_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;
create policy "bildirim sahibi görür" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "bildirim sahibi okundu işaretler" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "bildirim sahibi siler" on public.notifications for delete to authenticated using (user_id = auth.uid());

-- Yalnızca okundu bilgisi değiştirilebilir
create or replace function public.protect_notification()
returns trigger language plpgsql set search_path = public as $$
declare
  v_read timestamptz := new.read_at;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    new := old;
    new.read_at := v_read;
  end if;
  return new;
end $$;
create trigger notifications_protect before update on public.notifications
  for each row execute function public.protect_notification();

-- ---------------------------------------------------------------------
-- Sosyal bildirimler
-- ---------------------------------------------------------------------
create or replace function public.notify_social()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid;
begin
  if tg_table_name = 'post_likes' then
    select user_id into v_owner from public.posts where id = new.post_id;
    if v_owner is null or v_owner = new.user_id or public.is_blocked_between(v_owner, new.user_id) then return null; end if;
    -- Aynı kişinin aynı paylaşımı beğen-bırak-beğen yapması tekrar bildirim üretmesin
    if exists (select 1 from public.notifications where user_id = v_owner and type = 'like' and actor_id = new.user_id and post_id = new.post_id) then
      return null;
    end if;
    insert into public.notifications (user_id, type, actor_id, post_id) values (v_owner, 'like', new.user_id, new.post_id);
  elsif tg_table_name = 'post_comments' then
    select user_id into v_owner from public.posts where id = new.post_id;
    if v_owner is null or v_owner = new.user_id or public.is_blocked_between(v_owner, new.user_id) then return null; end if;
    insert into public.notifications (user_id, type, actor_id, post_id, body)
    values (v_owner, 'comment', new.user_id, new.post_id, left(new.body, 120));
  elsif tg_table_name = 'follows' then
    if exists (select 1 from public.notifications where user_id = new.followee_id and type = 'follow' and actor_id = new.follower_id
               and created_at > now() - interval '1 day') then
      return null;
    end if;
    insert into public.notifications (user_id, type, actor_id) values (new.followee_id, 'follow', new.follower_id);
  end if;
  return null;
end $$;

create trigger post_likes_notify after insert on public.post_likes for each row execute function public.notify_social();
create trigger post_comments_notify after insert on public.post_comments for each row execute function public.notify_social();
create trigger follows_notify after insert on public.follows for each row execute function public.notify_social();

-- ---------------------------------------------------------------------
-- Fiyat bildirimleri: bir mağazada fiyat düşünce
--  * İstediklerim'de hedef fiyat koyan ve fiyat hedefin altına inen herkese "price_target"
--  * İstediklerim/Favorilerim'de olup hedefi olmayanlara, düşüş %10 veya fazlaysa "price_drop"
-- Aynı ürün için kişi başı en fazla 3 günde bir bildirim.
-- ---------------------------------------------------------------------
create or replace function public.notify_price_drop()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_store text;
  v_name text;
begin
  if not new.in_stock or (tg_op = 'UPDATE' and new.price >= old.price) then
    return null;
  end if;
  select name into v_store from public.stores where id = new.store_id;
  select name into v_name from public.products where id = new.product_id;

  insert into public.notifications (user_id, type, product_id, body)
  select distinct l.user_id, 'price_target', new.product_id,
         format('%s hedef fiyatının altına düştü: %s TL (%s)', v_name, replace(to_char(new.price, 'FM999990.00'), '.', ','), v_store)
    from public.list_items li
    join public.lists l on l.id = li.list_id and l.kind = 'wishlist'
   where li.product_id = new.product_id
     and li.target_price is not null and new.price <= li.target_price
     and not exists (select 1 from public.notifications n where n.user_id = l.user_id and n.product_id = new.product_id
                     and n.type in ('price_target', 'price_drop') and n.created_at > now() - interval '3 days');

  if tg_op = 'UPDATE' and new.price <= old.price * 0.9 then
    insert into public.notifications (user_id, type, product_id, body)
    select distinct l.user_id, 'price_drop', new.product_id,
           format('%s, %s mağazasında %%%s indirimde: %s TL', v_name, v_store,
                  round((1 - new.price / old.price) * 100), replace(to_char(new.price, 'FM999990.00'), '.', ','))
      from public.list_items li
      join public.lists l on l.id = li.list_id and l.kind in ('wishlist', 'favorites')
     where li.product_id = new.product_id
       and not exists (select 1 from public.notifications n where n.user_id = l.user_id and n.product_id = new.product_id
                       and n.type in ('price_target', 'price_drop') and n.created_at > now() - interval '3 days');
  end if;
  return null;
end $$;

create trigger product_prices_notify after insert or update of price, in_stock on public.product_prices
  for each row execute function public.notify_price_drop();

-- Hedef fiyat koyulduğunda fiyat zaten altındaysa hemen haber ver
create or replace function public.notify_target_already_met()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_kind public.list_kind;
  v_user uuid;
  v_best record;
begin
  if new.target_price is null or (tg_op = 'UPDATE' and new.target_price is not distinct from old.target_price) then
    return null;
  end if;
  select kind, user_id into v_kind, v_user from public.lists where id = new.list_id;
  if v_kind <> 'wishlist' then return null; end if;
  select pp.price, s.name as store, p.name into v_best
    from public.product_prices pp join public.stores s on s.id = pp.store_id join public.products p on p.id = pp.product_id
   where pp.product_id = new.product_id and pp.in_stock order by pp.price limit 1;
  if v_best.price is not null and v_best.price <= new.target_price then
    insert into public.notifications (user_id, type, product_id, body)
    values (v_user, 'price_target', new.product_id,
            format('%s zaten hedef fiyatının altında: %s TL (%s)', v_best.name, replace(to_char(v_best.price, 'FM999990.00'), '.', ','), v_best.store));
  end if;
  return null;
end $$;

create trigger list_items_target_notify after insert or update of target_price on public.list_items
  for each row execute function public.notify_target_already_met();

revoke execute on function public.notify_social() from public, anon, authenticated;
revoke execute on function public.notify_price_drop() from public, anon, authenticated;
revoke execute on function public.notify_target_already_met() from public, anon, authenticated;

-- Bildirim listesi (gönderen adı, paylaşım fotoğrafı, ürün görseliyle)
create or replace function public.get_notifications(p_limit integer default 50)
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc), '[]'::jsonb)
    from (
      select n.id, n.type, n.body, n.created_at, n.read_at, n.post_id, n.product_id,
             case when a.id is null then null else jsonb_build_object('id', a.id, 'display_name', a.display_name) end as actor,
             (select ps.photo_urls[1] from public.posts ps where ps.id = n.post_id) as post_photo,
             (select pr.image_urls[1] from public.products pr where pr.id = n.product_id) as product_image
        from public.notifications n
        left join public.profiles a on a.id = n.actor_id
       where n.user_id = auth.uid()
         and (n.actor_id is null or not public.is_blocked_between(auth.uid(), n.actor_id))
       order by n.created_at desc
       limit least(greatest(p_limit, 1), 100)
    ) x;
$$;
revoke execute on function public.get_notifications(integer) from public, anon;
grant execute on function public.get_notifications(integer) to authenticated;
