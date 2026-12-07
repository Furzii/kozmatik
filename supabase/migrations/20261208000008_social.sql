-- =====================================================================
-- Kozmatik - Sosyal akış: paylaşımlar, ürün etiketleri, beğeni, yorum, takip, engelleme, şikâyet
-- =====================================================================

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- İki kullanıcıdan biri diğerini engellemiş mi
create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocks
     where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id);

-- Engelleyince iki yönlü takip de kalkar
create or replace function public.blocks_drop_follows()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.follows
   where (follower_id = new.blocker_id and followee_id = new.blocked_id)
      or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return new;
end $$;
create trigger blocks_after_insert after insert on public.blocks
  for each row execute function public.blocks_drop_follows();

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 1000),
  photo_urls text[] not null default '{}' check (cardinality(photo_urls) <= 4),
  like_count integer not null default 0,
  comment_count integer not null default 0,
  status public.review_status not null default 'published',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(photo_urls) > 0 or char_length(trim(body)) > 0)
);
create index posts_feed_idx on public.posts (created_at desc) where status = 'published';
create index posts_user_idx on public.posts (user_id, created_at desc);

create trigger posts_updated_at before update on public.posts
  for each row execute function public.set_updated_at();

create or replace function public.protect_post_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.like_count = 0;
    new.comment_count = 0;
    new.status = 'published';
    return new;
  end if;
  if not public.is_admin()
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     and pg_trigger_depth() = 1 then
    new.status = old.status;
    new.like_count = old.like_count;
    new.comment_count = old.comment_count;
    new.user_id = old.user_id;
  end if;
  return new;
end $$;
create trigger posts_protect before insert or update on public.posts
  for each row execute function public.protect_post_fields();

create table public.post_products (
  post_id uuid not null references public.posts (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  position smallint not null default 1,
  primary key (post_id, product_id)
);
create index post_products_product_idx on public.post_products (product_id);

create or replace function public.post_products_limit()
returns trigger language plpgsql set search_path = public as $$
begin
  if (select count(*) from public.post_products where post_id = new.post_id) >= 5 then
    raise exception 'Bir paylaşıma en fazla 5 ürün etiketlenebilir';
  end if;
  return new;
end $$;
create trigger post_products_limit before insert on public.post_products
  for each row execute function public.post_products_limit();

create table public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 500),
  status public.review_status not null default 'published',
  created_at timestamptz not null default now()
);
create index post_comments_post_idx on public.post_comments (post_id, created_at);

create or replace function public.protect_comment_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.status = 'published';
  elsif not public.is_admin() and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Yorum düzenlenemez';
  end if;
  return new;
end $$;
create trigger post_comments_protect before insert or update on public.post_comments
  for each row execute function public.protect_comment_fields();

-- Sayaçlar
create or replace function public.refresh_post_counts()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pid uuid := coalesce(new.post_id, old.post_id);
begin
  update public.posts set
    like_count = (select count(*) from public.post_likes where post_id = pid),
    comment_count = (select count(*) from public.post_comments where post_id = pid and status = 'published')
  where id = pid;
  return null;
end $$;
create trigger post_likes_count after insert or delete on public.post_likes
  for each row execute function public.refresh_post_counts();
create trigger post_comments_count after insert or update or delete on public.post_comments
  for each row execute function public.refresh_post_counts();

create table public.content_reports (
  id bigint generated always as identity primary key,
  post_id uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.post_comments (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 500),
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  check ((post_id is null) <> (comment_id is null))
);
create unique index content_reports_once on public.content_reports (reporter_id, coalesce(post_id, comment_id));

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.blocks enable row level security;
alter table public.follows enable row level security;
alter table public.posts enable row level security;
alter table public.post_products enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.content_reports enable row level security;

create policy "engel sahibi görür" on public.blocks for select to authenticated using (blocker_id = auth.uid());
create policy "engel sahibi ekler" on public.blocks for insert to authenticated with check (blocker_id = auth.uid());
create policy "engel sahibi kaldırır" on public.blocks for delete to authenticated using (blocker_id = auth.uid());

create policy "takip ilişkisi görünür" on public.follows for select to authenticated
  using (follower_id = auth.uid() or followee_id = auth.uid());
create policy "takip et" on public.follows for insert to authenticated
  with check (follower_id = auth.uid() and not public.is_blocked_between(follower_id, followee_id));
create policy "takibi bırak / takipçiyi çıkar" on public.follows for delete to authenticated
  using (follower_id = auth.uid() or followee_id = auth.uid());

create policy "paylaşımlar görünür" on public.posts for select to authenticated
  using (user_id = auth.uid() or public.is_admin()
         or (status = 'published' and not public.is_blocked_between(auth.uid(), user_id)));
create policy "paylaşım yap" on public.posts for insert to authenticated with check (user_id = auth.uid());
create policy "paylaşımı düzenle" on public.posts for update to authenticated
  using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());
create policy "paylaşımı sil" on public.posts for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "etiketler görünür" on public.post_products for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy "etiket ekle" on public.post_products for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid()));
create policy "etiket sil" on public.post_products for delete to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid()));

create policy "beğeni sahibi görür" on public.post_likes for select to authenticated using (user_id = auth.uid());
create policy "beğen" on public.post_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.posts p where p.id = post_id and p.status = 'published'));
create policy "beğeniyi geri al" on public.post_likes for delete to authenticated using (user_id = auth.uid());

create policy "yorumlar görünür" on public.post_comments for select to authenticated
  using (user_id = auth.uid() or public.is_admin()
         or (status = 'published' and not public.is_blocked_between(auth.uid(), user_id)
             and exists (select 1 from public.posts p where p.id = post_id)));
create policy "yorum yaz" on public.post_comments for insert to authenticated
  with check (user_id = auth.uid()
              and exists (select 1 from public.posts p where p.id = post_id and p.status = 'published'
                          and not public.is_blocked_between(auth.uid(), p.user_id)));
create policy "yorumu yöneticisi gizler" on public.post_comments for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "yorumu sil" on public.post_comments for delete to authenticated
  using (user_id = auth.uid() or public.is_admin()
         or exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid()));

create policy "şikâyet et" on public.content_reports for insert to authenticated with check (reporter_id = auth.uid());
create policy "admin şikâyetleri görür" on public.content_reports for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- Uygulamanın çağırdığı fonksiyonlar
-- ---------------------------------------------------------------------

-- Akış: herkes / takip ettiklerim / bir kullanıcının / bir ürünün paylaşımları
create or replace function public.get_feed(
  p_mode text default 'all',
  p_user uuid default null,
  p_product uuid default null,
  p_before timestamptz default null,
  p_limit integer default 20
)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Giriş gerekli'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc)
      from (
        select p.id, p.body, p.photo_urls, p.created_at, p.like_count, p.comment_count,
               (p.user_id = me) as is_mine,
               exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = me) as liked,
               jsonb_build_object('id', a.id, 'display_name', a.display_name, 'skin_types', a.skin_types) as author,
               coalesce((
                 select jsonb_agg(jsonb_build_object('id', pr.id, 'name', pr.name, 'brand', b.name, 'image_url', pr.image_urls[1],
                          'min_price', (select min(pp.price) from public.product_prices pp where pp.product_id = pr.id and pp.in_stock))
                          order by pt.position)
                   from public.post_products pt
                   join public.products pr on pr.id = pt.product_id and pr.is_active
                   join public.brands b on b.id = pr.brand_id
                  where pt.post_id = p.id
               ), '[]'::jsonb) as products
          from public.posts p
          join public.profiles a on a.id = p.user_id
         where (p.status = 'published' or p.user_id = me)
           and not public.is_blocked_between(me, p.user_id)
           and (p_mode <> 'following' or p.user_id = me
                or exists (select 1 from public.follows f where f.follower_id = me and f.followee_id = p.user_id))
           and (p_user is null or p.user_id = p_user)
           and (p_product is null or exists (select 1 from public.post_products pt where pt.post_id = p.id and pt.product_id = p_product))
           and (p_before is null or p.created_at < p_before)
         order by p.created_at desc
         limit least(greatest(p_limit, 1), 50)
      ) x
  ), '[]'::jsonb);
end $$;

create or replace function public.get_post_comments(p_post uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  owner uuid;
begin
  if me is null then raise exception 'Giriş gerekli'; end if;
  select user_id into owner from public.posts
   where id = p_post and (status = 'published' or user_id = me) and not public.is_blocked_between(me, user_id);
  if owner is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', c.id, 'body', c.body, 'created_at', c.created_at,
             'is_mine', c.user_id = me, 'can_delete', c.user_id = me or owner = me,
             'author', jsonb_build_object('id', a.id, 'display_name', a.display_name, 'skin_types', a.skin_types)
           ) order by c.created_at)
      from public.post_comments c
      join public.profiles a on a.id = c.user_id
     where c.post_id = p_post and c.status = 'published' and not public.is_blocked_between(me, c.user_id)
  ), '[]'::jsonb);
end $$;

create or replace function public.get_user_profile(p_user uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Giriş gerekli'; end if;
  return (
    select jsonb_build_object(
      'id', p.id,
      'display_name', p.display_name,
      'skin_types', p.skin_types,
      'is_me', p.id = me,
      'blocked_by_me', exists (select 1 from public.blocks where blocker_id = me and blocked_id = p.id),
      'blocked_me', exists (select 1 from public.blocks where blocker_id = p.id and blocked_id = me),
      'is_following', exists (select 1 from public.follows where follower_id = me and followee_id = p.id),
      'follows_me', exists (select 1 from public.follows where follower_id = p.id and followee_id = me),
      'followers', (select count(*) from public.follows where followee_id = p.id),
      'following', (select count(*) from public.follows where follower_id = p.id),
      'posts', (select count(*) from public.posts where user_id = p.id and status = 'published'),
      'reviews', (select count(*) from public.reviews where user_id = p.id and status = 'published')
    )
    from public.profiles p where p.id = p_user
  );
end $$;

revoke execute on function public.get_feed(text, uuid, uuid, timestamptz, integer) from public, anon;
revoke execute on function public.get_post_comments(uuid) from public, anon;
revoke execute on function public.get_user_profile(uuid) from public, anon;
grant execute on function public.get_feed(text, uuid, uuid, timestamptz, integer) to authenticated;
grant execute on function public.get_post_comments(uuid) to authenticated;
grant execute on function public.get_user_profile(uuid) to authenticated;
revoke execute on function public.blocks_drop_follows() from public, anon, authenticated;
revoke execute on function public.refresh_post_counts() from public, anon, authenticated;

-- Paylaşım fotoğrafları
insert into storage.buckets (id, name, public) values ('post-photos', 'post-photos', true)
on conflict (id) do nothing;
create policy "kullanıcı paylaşım fotoğrafı yükler" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "kullanıcı paylaşım fotoğrafını siler" on storage.objects for delete to authenticated
  using (bucket_id = 'post-photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
