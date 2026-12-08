-- Ana sayfa kayan kampanya alanı (slider) için görsel alanlar
alter table public.campaigns
  add column badge text check (char_length(badge) <= 12),          -- "%50", "1+1", "Kargo bedava"
  add column color text check (color ~ '^#[0-9A-Fa-f]{6}$'),       -- kart rengi; boşsa mağaza rengi
  add column image_url text,
  add column cta text check (char_length(cta) <= 24),               -- düğme yazısı
  add column is_featured boolean not null default false,            -- slider'da göster
  add column sort_order smallint not null default 0;

update public.campaigns set is_featured = true, badge = '%40''a varan', color = '#B0476A', cta = 'Hediyelere bak' where title = 'Yılbaşı indirimleri';
update public.campaigns set is_featured = true, badge = 'Parfüm', color = '#7A2E4E', cta = 'Parfümleri gör' where title = 'Sevgililer Günü';

-- Örnek: kullanıcı fikri "Cuma günü Gratis'te %50 indirim" (admin panelinden değiştirilebilir/silinebilir)
insert into public.campaigns (title, description, store_id, starts_on, ends_on, badge, cta, url, is_featured, sort_order)
select 'Cuma makyaj günü', 'Seçili makyaj ürünlerinde yarı fiyat. (Örnek kampanya)', id, '2026-12-11', '2026-12-11', '%50', 'Ürünlere bak', '/(tabs)/search', true, -1
  from public.stores where slug = 'gratis';
