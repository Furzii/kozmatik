-- Kozmatik - akış fonksiyonuna tek paylaşım getirme (paylaşım detayı ve paylaşım linkleri için)
drop function public.get_feed(text, uuid, uuid, timestamptz, integer);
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
           and (p_post is null or p.id = p_post)
         order by p.created_at desc
         limit least(greatest(p_limit, 1), 50)
      ) x
  ), '[]'::jsonb);
end $$;

revoke execute on function public.get_feed(text, uuid, uuid, timestamptz, integer, uuid) from public, anon;
grant execute on function public.get_feed(text, uuid, uuid, timestamptz, integer, uuid) to authenticated;
