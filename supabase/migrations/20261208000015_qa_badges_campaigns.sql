-- =====================================================================
-- Kozmatik - Ürün soru-cevap, uzman unvanı ve rozet verileri, renk mevsimi,
--            kampanya takvimi, ürün geri çağırma uyarısı
-- =====================================================================

-- ---------------------------------------------------------------------
-- Profil: uzman unvanı (yalnızca yönetici verir) ve renk mevsimi
-- ---------------------------------------------------------------------
alter table public.profiles
  add column expert_title text check (char_length(expert_title) <= 40),
  add column color_season text check (color_season in ('ilkbahar', 'yaz', 'sonbahar', 'kis'));

create or replace function public.protect_profile_role()
returns trigger language plpgsql set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.expert_title is distinct from old.expert_title)
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     and not public.is_admin() then
    raise exception 'Bu alanı değiştirme yetkiniz yok';
  end if;
  return new;
end $$;

-- Yöneticinin uzman unvanı verebilmesi için
create policy "admin profil günceller" on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop function public.get_public_profiles(uuid[]);
create function public.get_public_profiles(p_ids uuid[])
returns table (id uuid, display_name text, username text, avatar_url text, skin_types public.skin_type[], expert_title text)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.username, p.avatar_url, p.skin_types, p.expert_title
    from public.profiles p where p.id = any (p_ids) limit 100;
$$;
revoke execute on function public.get_public_profiles(uuid[]) from public, anon;
grant execute on function public.get_public_profiles(uuid[]) to authenticated;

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
      'expert_title', p.expert_title,
      'is_me', p.id = me,
      'blocked_by_me', exists (select 1 from public.blocks where blocker_id = me and blocked_id = p.id),
      'blocked_me', exists (select 1 from public.blocks where blocker_id = p.id and blocked_id = me),
      'is_following', exists (select 1 from public.follows where follower_id = me and followee_id = p.id),
      'follows_me', exists (select 1 from public.follows where follower_id = p.id and followee_id = me),
      'followers', (select count(*) from public.follows where followee_id = p.id),
      'following', (select count(*) from public.follows where follower_id = p.id),
      'posts', (select count(*) from public.posts where user_id = p.id and status = 'published'),
      'reviews', (select count(*) from public.reviews where user_id = p.id and status = 'published'),
      'helpful', (select coalesce(sum(helpful_count), 0) from public.reviews where user_id = p.id and status = 'published'),
      'review_photos', (select count(*) from public.reviews where user_id = p.id and status = 'published' and cardinality(photo_urls) > 0),
      'answers', (select count(*) from public.product_answers where user_id = p.id and status = 'published'),
      'member_since', p.created_at
    )
    from public.profiles p where p.id = p_user
  );
end $$;

-- ---------------------------------------------------------------------
-- Soru-cevap
-- ---------------------------------------------------------------------
create table public.product_questions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 5 and 300),
  status public.review_status not null default 'published',
  created_at timestamptz not null default now()
);
create index product_questions_product_idx on public.product_questions (product_id, created_at desc);

create table public.product_answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.product_questions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 2 and 500),
  status public.review_status not null default 'published',
  created_at timestamptz not null default now()
);
create index product_answers_question_idx on public.product_answers (question_id, created_at);

-- Durum alanını yalnızca yönetici (ya da otomatik gizleme) değiştirir
create or replace function public.protect_qa_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.status = 'published';
  elsif not public.is_admin()
        and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
        and pg_trigger_depth() = 1 then
    raise exception 'Bu içerik düzenlenemez';
  end if;
  return new;
end $$;
create trigger product_questions_protect before insert or update on public.product_questions
  for each row execute function public.protect_qa_fields();
create trigger product_answers_protect before insert or update on public.product_answers
  for each row execute function public.protect_qa_fields();
create trigger product_questions_check_content before insert on public.product_questions
  for each row execute function public.check_user_content();
create trigger product_answers_check_content before insert on public.product_answers
  for each row execute function public.check_user_content();

alter table public.product_questions enable row level security;
alter table public.product_answers enable row level security;

create policy "sorular görünür" on public.product_questions for select to authenticated
  using (status = 'published' or user_id = auth.uid() or public.is_admin());
create policy "soru sor" on public.product_questions for insert to authenticated with check (user_id = auth.uid());
create policy "soruyu yönet" on public.product_questions for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "soruyu sil" on public.product_questions for delete to authenticated using (user_id = auth.uid() or public.is_admin());

create policy "cevaplar görünür" on public.product_answers for select to authenticated
  using (status = 'published' or user_id = auth.uid() or public.is_admin());
create policy "cevap yaz" on public.product_answers for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.product_questions q where q.id = question_id and q.status = 'published'));
create policy "cevabı yönet" on public.product_answers for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "cevabı sil" on public.product_answers for delete to authenticated using (user_id = auth.uid() or public.is_admin());

create or replace function public.get_product_qa(p_product uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Giriş gerekli'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', q.id, 'body', q.body, 'created_at', q.created_at, 'is_mine', q.user_id = me,
             'author', jsonb_build_object('id', qa.id, 'display_name', qa.display_name, 'expert_title', qa.expert_title),
             'answers', coalesce((
               select jsonb_agg(jsonb_build_object(
                        'id', a.id, 'body', a.body, 'created_at', a.created_at, 'is_mine', a.user_id = me,
                        'author', jsonb_build_object('id', aa.id, 'display_name', aa.display_name, 'expert_title', aa.expert_title, 'skin_types', aa.skin_types)
                      ) order by (aa.expert_title is not null) desc, a.created_at)
                 from public.product_answers a join public.profiles aa on aa.id = a.user_id
                where a.question_id = q.id and a.status = 'published' and not public.is_blocked_between(me, a.user_id)
             ), '[]'::jsonb)
           ) order by q.created_at desc)
      from public.product_questions q join public.profiles qa on qa.id = q.user_id
     where q.product_id = p_product and q.status = 'published' and not public.is_blocked_between(me, q.user_id)
  ), '[]'::jsonb);
end $$;
revoke execute on function public.get_product_qa(uuid) from public, anon;
grant execute on function public.get_product_qa(uuid) to authenticated;

-- Şikâyet ve otomatik gizleme soru-cevabı da kapsasın
alter table public.content_reports
  add column question_id uuid references public.product_questions (id) on delete cascade,
  add column answer_id uuid references public.product_answers (id) on delete cascade;
alter table public.content_reports drop constraint content_reports_check;
alter table public.content_reports add constraint content_reports_one_target
  check (num_nonnulls(post_id, comment_id, question_id, answer_id) = 1);
drop index public.content_reports_once;
create unique index content_reports_once on public.content_reports (reporter_id, coalesce(post_id, comment_id, question_id, answer_id));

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
    elsif new.question_id is not null
       and (select count(distinct reporter_id) from public.content_reports where question_id = new.question_id and not resolved) >= 3 then
      update public.product_questions set status = 'hidden' where id = new.question_id and status = 'published';
    elsif new.answer_id is not null
       and (select count(distinct reporter_id) from public.content_reports where answer_id = new.answer_id and not resolved) >= 3 then
      update public.product_answers set status = 'hidden' where id = new.answer_id and status = 'published';
    end if;
  else
    if (select count(distinct reporter_id) from public.review_reports where review_id = new.review_id and not resolved) >= 3 then
      update public.reviews set status = 'hidden' where id = new.review_id and status = 'published';
    end if;
  end if;
  return null;
end $$;

-- Sorusuna cevap gelince bildirim
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('like', 'comment', 'follow', 'price_target', 'price_drop', 'answer'));

create or replace function public.notify_answer()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  q record;
begin
  select user_id, product_id into q from public.product_questions where id = new.question_id;
  if q.user_id is null or q.user_id = new.user_id or public.is_blocked_between(q.user_id, new.user_id) then return null; end if;
  insert into public.notifications (user_id, type, actor_id, product_id, body)
  values (q.user_id, 'answer', new.user_id, q.product_id, left(new.body, 120));
  return null;
end $$;
create trigger product_answers_notify after insert on public.product_answers for each row execute function public.notify_answer();
revoke execute on function public.notify_answer() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Kampanya takvimi (Efsane Cuma, Kadınlar Günü...) ve geri çağırma uyarısı
-- ---------------------------------------------------------------------
create table public.campaigns (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 3 and 80),
  description text not null default '',
  store_id smallint references public.stores (id) on delete set null,
  starts_on date not null,
  ends_on date not null,
  url text,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
alter table public.campaigns enable row level security;
create policy "kampanyalar herkese açık" on public.campaigns for select to anon, authenticated using (true);
create policy "kampanyaları admin yönetir" on public.campaigns for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Bilinen dönemler (tarihleri yönetim panelinden güncellenebilir)
insert into public.campaigns (title, description, starts_on, ends_on) values
  ('Yılbaşı indirimleri', 'Mağazaların çoğunda hediye setleri ve parfümlerde yılbaşı kampanyaları.', '2026-12-15', '2026-12-31'),
  ('Sevgililer Günü', 'Parfüm, ruj ve hediye setlerinde Sevgililer Günü indirimleri.', '2027-02-01', '2027-02-14'),
  ('Dünya Kadınlar Günü', '8 Mart dolayısıyla kozmetikte özel indirimler.', '2027-03-01', '2027-03-08'),
  ('Anneler Günü', 'Cilt bakımı, parfüm ve hediye setlerinde Anneler Günü kampanyaları.', '2027-04-26', '2027-05-09');

alter table public.products add column recall_note text check (char_length(recall_note) <= 300);
