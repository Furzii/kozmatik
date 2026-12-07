-- =====================================================================
-- Kozmatik - Bakım rutini (sabah / akşam) ve akışta paylaşım durumu
-- =====================================================================

create table public.routine_steps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  slot text not null check (slot in ('morning', 'evening')),
  product_id uuid not null references public.products (id) on delete cascade,
  position smallint not null default 1,
  note text check (char_length(note) <= 100),
  created_at timestamptz not null default now(),
  unique (user_id, slot, product_id)
);
create index routine_steps_user_idx on public.routine_steps (user_id, slot, position);

create table public.routine_checks (
  step_id uuid not null references public.routine_steps (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (step_id, day)
);
create index routine_checks_user_idx on public.routine_checks (user_id, day);

alter table public.routine_steps enable row level security;
alter table public.routine_checks enable row level security;

create policy "rutin sahibi" on public.routine_steps for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "rutin işareti sahibi" on public.routine_checks for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.routine_steps s where s.id = step_id and s.user_id = auth.uid()));

-- Akış: kendi gizlenmiş paylaşımını "gizlendi" olarak görebilmek için durum alanı eklendi
create or replace function public.get_feed(
  p_mode text default 'all',
  p_user uuid default null,
  p_product uuid default null,
  p_before timestamptz default null,
  p_limit integer default 20,
  p_post uuid default null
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
        select p.id, p.body, p.photo_urls, p.created_at, p.like_count, p.comment_count, p.status,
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
           and (p_post is null or p.id = p_post)
         order by p.created_at desc
         limit least(greatest(p_limit, 1), 50)
      ) x
  ), '[]'::jsonb);
end $$;

revoke execute on function public.get_feed(text, uuid, uuid, timestamptz, integer, uuid) from public, anon;
grant execute on function public.get_feed(text, uuid, uuid, timestamptz, integer, uuid) to authenticated;
