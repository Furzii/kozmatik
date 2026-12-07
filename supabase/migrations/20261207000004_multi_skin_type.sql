-- =====================================================================
-- Kozmatik - Cilt tipi çoklu seçim
-- Bir kullanıcı birden fazla cilt tipi seçebilir (ör. karma + hassas).
-- =====================================================================

-- Profil
alter table public.profiles add column skin_types public.skin_type[] not null default '{}';
update public.profiles set skin_types = array[skin_type] where skin_type is not null;

-- Yorumlar: yorumcunun yorum anındaki cilt tipleri
alter table public.reviews add column reviewer_skin_types public.skin_type[] not null default '{}';
update public.reviews set reviewer_skin_types = array[reviewer_skin_type] where reviewer_skin_type is not null;
create index reviews_skin_types_idx on public.reviews using gin (reviewer_skin_types);

create or replace function public.review_snapshot_skin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    select skin_types into new.reviewer_skin_types from public.profiles where id = new.user_id;
    new.reviewer_skin_types = coalesce(new.reviewer_skin_types, '{}');
    new.helpful_count = 0;
    new.status = 'published';
  end if;
  return new;
end $$;
revoke execute on function public.review_snapshot_skin() from public, anon, authenticated;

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
    new.reviewer_skin_types = old.reviewer_skin_types;
  end if;
  return new;
end $$;

drop function public.get_public_profiles(uuid[]);
create function public.get_public_profiles(p_ids uuid[])
returns table (id uuid, display_name text, username text, avatar_url text, skin_types public.skin_type[])
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.username, p.avatar_url, p.skin_types
    from public.profiles p where p.id = any (p_ids) limit 100;
$$;

alter table public.reviews drop column reviewer_skin_type;
alter table public.profiles drop column skin_type;
