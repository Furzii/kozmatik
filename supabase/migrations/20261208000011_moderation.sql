-- =====================================================================
-- Kozmatik - İçerik güvenliği
-- 1) Yasaklı kelime filtresi (paylaşım, paylaşım yorumu, ürün yorumu)
-- 2) Bağlantı (link) paylaşımı engeli: spam ve dolandırıcılığa karşı
-- 3) 3 farklı kişi şikâyet edince içerik otomatik gizlenir, yönetici panelde inceler
-- =====================================================================

-- Metni karşılaştırma için sadeleştirir: küçük harf, rakamla yazılmış harfler, tekrar eden harfler
create or replace function public.mod_normalize(t text)
returns text language sql immutable set search_path = public as $$
  select regexp_replace(
           translate(lower(translate(coalesce(t, ''), 'İIŞĞÜÖÇ', 'iışğüöç')), '0134578@$€', 'oieastbase'),
           '(.)\1+', '\1', 'g');
$$;

create table public.moderation_terms (
  term text primary key check (char_length(term) between 2 and 40),
  norm text generated always as (public.mod_normalize(term)) stored,
  is_prefix boolean not null default false, -- true: kelimenin çekimli halleri de yakalanır (ör. "kahpe" → "kahpeler")
  created_at timestamptz not null default now()
);
alter table public.moderation_terms enable row level security;
create policy "admin yasaklı kelimeleri yönetir" on public.moderation_terms for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into public.moderation_terms (term, is_prefix) values
  ('amk', false), ('aq', false), ('amq', false), ('oç', false), ('piç', true), ('sik', false), ('sikik', true),
  ('siktir', true), ('sikeyim', false), ('sikerim', false), ('sikim', false), ('yarrak', true), ('göt', false),
  ('götveren', true), ('amcık', true), ('amına', false), ('orospu', true), ('kahpe', true), ('pezevenk', true),
  ('şerefsiz', true), ('yavşak', true), ('ibne', true), ('kaltak', true), ('sürtük', true), ('fahişe', true),
  ('gerizekalı', true), ('aşağılık', true), ('dangalak', true), ('puşt', true), ('godoş', true), ('gavat', true),
  ('avradını', false), ('ananı', false), ('ananın', false), ('bacını', false)
on conflict do nothing;

-- Metindeki ilk yasaklı ifadeyi döndürür (yoksa null)
create or replace function public.find_banned_term(t text)
returns text language sql stable security definer set search_path = public as $$
  select m.term
    from regexp_split_to_table(public.mod_normalize(t), '[^a-zçğıöşü]+') as tok
    join public.moderation_terms m
      on tok <> '' and (tok = m.norm or (m.is_prefix and tok like m.norm || '%'))
   limit 1;
$$;
revoke execute on function public.find_banned_term(text) from public, anon, authenticated;

create or replace function public.check_user_content()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_text text;
begin
  if public.is_admin() or coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role' then
    return new;
  end if;
  -- Tablolar farklı alanlara sahip olduğu için satırı json olarak oku (reviews: başlık + metin)
  v_text := coalesce(to_jsonb(new) ->> 'title', '') || ' ' || coalesce(to_jsonb(new) ->> 'body', '');
  if tg_op = 'UPDATE' and v_text is not distinct from
       (coalesce(to_jsonb(old) ->> 'title', '') || ' ' || coalesce(to_jsonb(old) ->> 'body', '')) then
    return new; -- metin değişmediyse (ör. sayaç güncellemesi) kontrol etme
  end if;
  if public.find_banned_term(v_text) is not null then
    raise exception 'Yazdığın metin uygun olmayan bir ifade içeriyor. Lütfen düzenleyip tekrar dene.'
      using errcode = 'P0001', hint = 'kozmatik_banned_term';
  end if;
  if v_text ~* '(https?://|www\.|\m[a-z0-9-]+\.(com|net|org|xyz|link|ly|me|io|co)\M|t\.me/|wa\.me/)' then
    raise exception 'Güvenliğin için paylaşımlarda ve yorumlarda bağlantı (link) paylaşılamaz.'
      using errcode = 'P0001', hint = 'kozmatik_link';
  end if;
  return new;
end $$;
revoke execute on function public.check_user_content() from public, anon, authenticated;

create trigger posts_check_content before insert or update on public.posts
  for each row execute function public.check_user_content();
create trigger post_comments_check_content before insert on public.post_comments
  for each row execute function public.check_user_content();
create trigger reviews_check_content before insert or update on public.reviews
  for each row execute function public.check_user_content();

-- Otomatik gizleme sırasında yorum durumunun değişebilmesi için: tetikleyici içinden gelen güncellemeye izin ver
create or replace function public.protect_comment_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.status = 'published';
  elsif not public.is_admin()
        and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
        and pg_trigger_depth() = 1 then
    raise exception 'Yorum düzenlenemez';
  end if;
  return new;
end $$;

-- 3 farklı kişi şikâyet edince gizle
create or replace function public.auto_hide_reported()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'content_reports' then
    if new.post_id is not null
       and (select count(distinct reporter_id) from public.content_reports where post_id = new.post_id and not resolved) >= 3 then
      update public.posts set status = 'hidden' where id = new.post_id and status = 'published';
    elsif new.comment_id is not null
       and (select count(distinct reporter_id) from public.content_reports where comment_id = new.comment_id and not resolved) >= 3 then
      update public.post_comments set status = 'hidden' where id = new.comment_id and status = 'published';
    end if;
  else
    if (select count(distinct reporter_id) from public.review_reports where review_id = new.review_id and not resolved) >= 3 then
      update public.reviews set status = 'hidden' where id = new.review_id and status = 'published';
    end if;
  end if;
  return null;
end $$;
revoke execute on function public.auto_hide_reported() from public, anon, authenticated;

create trigger content_reports_auto_hide after insert on public.content_reports
  for each row execute function public.auto_hide_reported();
create trigger review_reports_auto_hide after insert on public.review_reports
  for each row execute function public.auto_hide_reported();
