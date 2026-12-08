-- Anlık bildirim (APNs): cihaz anahtarları ve yeni bildirimde "push" sunucu fonksiyonunu tetikleme.
create extension if not exists pg_net with schema extensions;

create table public.push_tokens (
  token text primary key check (char_length(token) between 32 and 200),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null default 'ios' check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
create policy "kendi cihazlarım" on public.push_tokens for select to authenticated using (user_id = auth.uid());
create policy "kendi cihazımı sil" on public.push_tokens for delete to authenticated using (user_id = auth.uid());

-- Aynı telefonda hesap değişirse anahtar yeni hesaba geçer
create or replace function public.register_push_token(p_token text, p_platform text default 'ios')
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, auth.uid(), p_platform, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;
revoke execute on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

create or replace function public.notify_push()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  if exists (select 1 from public.push_tokens where user_id = new.user_id) then
    perform net.http_post(
      url := 'https://eqlhulgaejapgikeeegr.supabase.co/functions/v1/push',
      body := jsonb_build_object('id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 5000
    );
  end if;
  return null;
end $$;
revoke execute on function public.notify_push() from public, anon, authenticated;
create trigger notifications_push after insert on public.notifications for each row execute function public.notify_push();
