-- =====================================================================
-- Kozmatik - Başlangıç verisi
-- Kategoriler, mağazalar, alerjenler ve içerik sözlüğü gerçek kullanım içindir.
-- "DEMO ÜRÜNLER" bölümündeki ürün adları, içerik listeleri ve fiyatlar
-- yalnızca uygulamayı denemek için uydurulmuştur. Yayına almadan önce silin.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Alerjen ve hassasiyet grupları
-- ---------------------------------------------------------------------
insert into public.allergens (code, name, description, sort_order) values
  ('parfum',      'Parfüm / koku',        'Parfüm ve koku verici maddeler (linalool, limonene gibi).', 1),
  ('paraben',     'Paraben',              'Koruyucu olarak kullanılan paraben grubu.', 2),
  ('alkol',       'Kurutucu alkol',       'Alcohol denat. gibi cildi kurutabilen alkoller. Cetearyl alcohol gibi yağ alkolleri bu gruba girmez.', 3),
  ('sulfat',      'Sülfat',               'SLS ve SLES gibi güçlü köpürtücü temizleyiciler.', 4),
  ('silikon',     'Silikon',              'Dimethicone ve siloxane türevleri.', 5),
  ('lanolin',     'Lanolin',              'Koyun yününden elde edilen yağ.', 6),
  ('esans',       'Esansiyel yağlar',     'Lavanta, çay ağacı, nane gibi bitkisel uçucu yağlar.', 7),
  ('formaldehit', 'Formaldehit salıcılar','DMDM hydantoin gibi formaldehit salan koruyucular.', 8),
  ('retinoid',    'Retinoidler',          'Retinol ve türevleri. Hamilelikte genellikle önerilmez.', 9);

-- ---------------------------------------------------------------------
-- Kategoriler (ana kategori + alt kategoriler)
-- ---------------------------------------------------------------------
insert into public.categories (slug, name, icon, sort_order) values
  ('makyaj',          'Makyaj',               'color-palette-outline', 1),
  ('cilt-bakimi',     'Cilt Bakımı',          'water-outline',         2),
  ('gunes-koruma',    'Güneş Koruma',         'sunny-outline',         3),
  ('parfum',          'Parfüm ve Koku',       'flower-outline',        4),
  ('sac',             'Saç',                  'cut-outline',           5),
  ('vucut-bakimi',    'Vücut Bakımı',         'body-outline',          6),
  ('tirnak',          'Tırnak',               'hand-left-outline',     7),
  ('epilasyon',       'Epilasyon',            'leaf-outline',          8),
  ('kisisel-hijyen',  'Kişisel Hijyen',       'heart-outline',         9),
  ('hamilelik',       'Hamilelik ve Emzirme', 'happy-outline',         10),
  ('dermokozmetik',   'Dermokozmetik',        'medkit-outline',        11),
  ('takviye',         'Gıda Takviyeleri',     'nutrition-outline',     12),
  ('aksesuar',        'Aksesuar ve Cihazlar', 'brush-outline',         13),
  ('hediye-setleri',  'Hediye Setleri',       'gift-outline',          14);

insert into public.categories (parent_id, slug, name, sort_order)
select c.id, v.slug, v.name, v.ord
  from (values
    ('makyaj', 'ruj', 'Ruj', 1), ('makyaj', 'fondoten', 'Fondöten', 2), ('makyaj', 'kapatici', 'Kapatıcı', 3),
    ('makyaj', 'maskara', 'Maskara', 4), ('makyaj', 'far', 'Far', 5), ('makyaj', 'allik', 'Allık', 6),
    ('makyaj', 'kas', 'Kaş Ürünleri', 7), ('makyaj', 'eyeliner', 'Eyeliner', 8),
    ('cilt-bakimi', 'temizleyici', 'Temizleyici', 1), ('cilt-bakimi', 'tonik', 'Tonik', 2),
    ('cilt-bakimi', 'serum', 'Serum', 3), ('cilt-bakimi', 'nemlendirici', 'Nemlendirici', 4),
    ('cilt-bakimi', 'maske', 'Maske', 5), ('cilt-bakimi', 'goz-kremi', 'Göz Kremi', 6),
    ('gunes-koruma', 'yuz-gunes', 'Yüz Güneş Kremi', 1), ('gunes-koruma', 'vucut-gunes', 'Vücut Güneş Kremi', 2),
    ('parfum', 'kadin-parfum', 'Parfüm', 1), ('parfum', 'body-mist', 'Body Mist', 2), ('parfum', 'deodorant', 'Deodorant', 3),
    ('sac', 'sampuan', 'Şampuan', 1), ('sac', 'sac-kremi', 'Saç Kremi', 2), ('sac', 'sac-maskesi', 'Saç Maskesi', 3),
    ('sac', 'sac-boyasi', 'Saç Boyası', 4), ('sac', 'sekillendirici', 'Şekillendirici', 5),
    ('vucut-bakimi', 'dus-jeli', 'Duş Jeli', 1), ('vucut-bakimi', 'vucut-losyonu', 'Vücut Losyonu', 2),
    ('vucut-bakimi', 'el-ayak', 'El ve Ayak Bakımı', 3),
    ('tirnak', 'oje', 'Oje', 1), ('tirnak', 'kalici-oje', 'Kalıcı Oje', 2), ('tirnak', 'tirnak-bakimi', 'Tırnak Bakımı', 3),
    ('epilasyon', 'agda', 'Ağda', 1), ('epilasyon', 'tuy-dokucu', 'Tüy Dökücü', 2),
    ('kisisel-hijyen', 'ped', 'Ped', 1), ('kisisel-hijyen', 'tampon', 'Tampon', 2),
    ('kisisel-hijyen', 'menstrual-cup', 'Menstrual Cup', 3), ('kisisel-hijyen', 'intim-bakim', 'İntim Bakım', 4),
    ('aksesuar', 'firca-sunger', 'Fırça ve Sünger', 1), ('aksesuar', 'sac-cihazlari', 'Saç Cihazları', 2),
    ('aksesuar', 'cilt-cihazlari', 'Cilt Bakım Cihazları', 3)
  ) as v(parent_slug, slug, name, ord)
  join public.categories c on c.slug = v.parent_slug;

-- ---------------------------------------------------------------------
-- Mağazalar
-- ---------------------------------------------------------------------
insert into public.stores (name, slug, website, brand_color) values
  ('Trendyol',    'trendyol',    'https://www.trendyol.com',    '#F27A1A'),
  ('Hepsiburada', 'hepsiburada', 'https://www.hepsiburada.com', '#FF6000'),
  ('Amazon TR',   'amazon-tr',   'https://www.amazon.com.tr',   '#232F3E'),
  ('n11',         'n11',         'https://www.n11.com',         '#7A3FF2'),
  ('Gratis',      'gratis',      'https://www.gratis.com',      '#E4007C'),
  ('Watsons',     'watsons',     'https://www.watsons.com.tr',  '#00A0A8'),
  ('Rossmann',    'rossmann',    'https://www.rossmann.com.tr', '#C3002F'),
  ('Sephora',     'sephora',     'https://www.sephora.com.tr',  '#000000'),
  ('Eve Shop',    'eve-shop',    'https://www.eveshop.com.tr',  '#D6006E'),
  ('Boyner',      'boyner',      'https://www.boyner.com.tr',   '#1A1A1A');

-- ---------------------------------------------------------------------
-- İçerik sözlüğü ve alerjen eşleşmeleri
-- ---------------------------------------------------------------------
insert into public.ingredients (inci_name, common_name, description, comedogenic_rating) values
  ('AQUA', 'Su', 'Formülün taşıyıcı bileşeni.', 0),
  ('GLYCERIN', 'Gliserin', 'Cilde nem çeken nemlendirici.', 0),
  ('NIACINAMIDE', 'Niasinamid (B3 vitamini)', 'Gözenek görünümü, leke ve cilt bariyeri için.', 0),
  ('SODIUM HYALURONATE', 'Hyaluronik asit', 'Yoğun nem tutucu.', 0),
  ('PANTHENOL', 'Pantenol (B5 vitamini)', 'Yatıştırıcı ve nemlendirici.', 0),
  ('TOCOPHEROL', 'E vitamini', 'Antioksidan.', 2),
  ('BUTYROSPERMUM PARKII BUTTER', 'Shea yağı', 'Besleyici bitkisel yağ.', 0),
  ('RICINUS COMMUNIS SEED OIL', 'Hint yağı', 'Parlaklık ve kayganlık verir.', 1),
  ('CERA ALBA', 'Balmumu', 'Kıvam verici.', 2),
  ('CETEARYL ALCOHOL', 'Setearil alkol', 'Yağ alkolüdür; cildi kurutmaz, kıvam verir.', 2),
  ('PHENOXYETHANOL', 'Fenoksietanol', 'Yaygın koruyucu.', 0),
  ('TITANIUM DIOXIDE', 'Titanyum dioksit', 'Mineral güneş filtresi ve beyaz pigment.', 0),
  ('ZINC OXIDE', 'Çinko oksit', 'Mineral güneş filtresi.', 1),
  ('CI 77491', 'Demir oksit (kırmızı)', 'Renk pigmenti.', 0),
  ('CI 77499', 'Demir oksit (siyah)', 'Renk pigmenti.', 0),
  ('CAPRYLIC/CAPRIC TRIGLYCERIDE', 'Kaprilik trigliserit', 'Hafif yumuşatıcı yağ.', 1),
  ('PARFUM', 'Parfüm', 'Koku verici karışım.', 0),
  ('LINALOOL', 'Linalool', 'Koku bileşeni, alerjen olarak bildirilmesi zorunludur.', 0),
  ('LIMONENE', 'Limonen', 'Koku bileşeni, alerjen olarak bildirilmesi zorunludur.', 0),
  ('METHYLPARABEN', 'Metilparaben', 'Paraben grubu koruyucu.', 0),
  ('PROPYLPARABEN', 'Propilparaben', 'Paraben grubu koruyucu.', 0),
  ('ALCOHOL DENAT.', 'Denatüre alkol', 'Hızlı kuruma sağlar, cildi kurutabilir.', 0),
  ('SODIUM LAURETH SULFATE', 'SLES', 'Köpürtücü temizleyici.', 3),
  ('SODIUM LAURYL SULFATE', 'SLS', 'Güçlü köpürtücü temizleyici.', 5),
  ('DIMETHICONE', 'Dimetikon', 'Silikon; pürüzsüz his verir.', 1),
  ('CYCLOPENTASILOXANE', 'Siklopentasiloksan', 'Uçucu silikon.', 0),
  ('LANOLIN', 'Lanolin', 'Yün yağı; yoğun nemlendirici.', 4),
  ('LAVANDULA ANGUSTIFOLIA OIL', 'Lavanta yağı', 'Esansiyel yağ.', 0),
  ('MELALEUCA ALTERNIFOLIA LEAF OIL', 'Çay ağacı yağı', 'Esansiyel yağ.', 0),
  ('DMDM HYDANTOIN', 'DMDM hidantoin', 'Formaldehit salan koruyucu.', 0),
  ('RETINOL', 'Retinol', 'A vitamini türevi; yaşlanma karşıtı.', 0),
  ('SALICYLIC ACID', 'Salisilik asit (BHA)', 'Gözenek temizleyici asit.', 0);

insert into public.ingredient_allergens (ingredient_id, allergen_id)
select i.id, a.id
  from (values
    ('PARFUM', 'parfum'), ('LINALOOL', 'parfum'), ('LIMONENE', 'parfum'),
    ('METHYLPARABEN', 'paraben'), ('PROPYLPARABEN', 'paraben'),
    ('ALCOHOL DENAT.', 'alkol'),
    ('SODIUM LAURETH SULFATE', 'sulfat'), ('SODIUM LAURYL SULFATE', 'sulfat'),
    ('DIMETHICONE', 'silikon'), ('CYCLOPENTASILOXANE', 'silikon'),
    ('LANOLIN', 'lanolin'),
    ('LAVANDULA ANGUSTIFOLIA OIL', 'esans'), ('MELALEUCA ALTERNIFOLIA LEAF OIL', 'esans'),
    ('DMDM HYDANTOIN', 'formaldehit'),
    ('RETINOL', 'retinoid')
  ) as v(inci, code)
  join public.ingredients i on i.inci_name = v.inci
  join public.allergens a on a.code = v.code;

-- ---------------------------------------------------------------------
-- Markalar
-- ---------------------------------------------------------------------
insert into public.brands (name, slug, is_local) values
  ('Flormar', 'flormar', true),
  ('Golden Rose', 'golden-rose', true),
  ('Pastel', 'pastel', true),
  ('Farmasi', 'farmasi', true),
  ('Maybelline', 'maybelline', false),
  ('L''Oréal Paris', 'loreal-paris', false),
  ('The Ordinary', 'the-ordinary', false),
  ('La Roche-Posay', 'la-roche-posay', false),
  ('CeraVe', 'cerave', false),
  ('Nivea', 'nivea', false);

-- =====================================================================
-- DEMO ÜRÜNLER (uydurma veri - yayına almadan silin)
-- =====================================================================
create function pg_temp.demo_product(
  p_slug text, p_brand text, p_category text, p_name text, p_desc text,
  p_size numeric, p_unit public.size_unit,
  p_vegan boolean, p_cf boolean, p_halal boolean,
  p_ingredients text[], p_prices jsonb, p_shades jsonb default '[]'
) returns void language plpgsql as $$
declare
  v_id uuid;
  v_i int;
  v_price jsonb;
  v_shade jsonb;
  v_ord int := 0;
begin
  insert into public.products (slug, brand_id, category_id, name, description, size_value, size_unit,
                               is_vegan, is_cruelty_free, is_halal)
  values (p_slug,
          (select id from public.brands where slug = p_brand),
          (select id from public.categories where slug = p_category),
          p_name, p_desc, p_size, p_unit, p_vegan, p_cf, p_halal)
  returning id into v_id;

  for v_i in 1 .. cardinality(p_ingredients) loop
    insert into public.product_ingredients (product_id, ingredient_id, position)
    values (v_id, (select id from public.ingredients where inci_name = p_ingredients[v_i]), v_i);
  end loop;

  for v_price in select * from jsonb_array_elements(p_prices) loop
    insert into public.product_prices (product_id, store_id, price, old_price, shipping_fee, url)
    select v_id, s.id, (v_price ->> 'p')::numeric, (v_price ->> 'old')::numeric,
           coalesce((v_price ->> 'ship')::numeric, 0),
           s.website -- demo: gerçek üründe affiliate ürün linki gelir
      from public.stores s where s.slug = v_price ->> 's';
  end loop;

  for v_shade in select * from jsonb_array_elements(p_shades) loop
    v_ord := v_ord + 1;
    insert into public.product_shades (product_id, name, hex, sort_order)
    values (v_id, v_shade ->> 'n', v_shade ->> 'h', v_ord);
  end loop;
end $$;

select pg_temp.demo_product('demo-mat-ruj', 'flormar', 'ruj', 'Demo Kalıcı Mat Ruj',
  'Gün boyu kalıcı, kurutmayan mat ruj. (Demo ürün)', 4, 'g', false, true, true,
  array['RICINUS COMMUNIS SEED OIL','CERA ALBA','CAPRYLIC/CAPRIC TRIGLYCERIDE','TOCOPHEROL','PARFUM','LINALOOL','CI 77491'],
  '[{"s":"trendyol","p":100},{"s":"gratis","p":75,"old":95},{"s":"watsons","p":82},{"s":"rossmann","p":89}]',
  '[{"n":"01 Gül Kurusu","h":"#B76E79"},{"n":"02 Kiremit","h":"#A0442C"},{"n":"03 Klasik Kırmızı","h":"#B3122E"}]');

select pg_temp.demo_product('demo-nemli-ruj', 'golden-rose', 'ruj', 'Demo Nemlendirici Parlak Ruj',
  'Shea yağı içeren, parfümsüz bakım ruju. (Demo ürün)', 3.5, 'g', true, true, true,
  array['RICINUS COMMUNIS SEED OIL','BUTYROSPERMUM PARKII BUTTER','CERA ALBA','TOCOPHEROL','CI 77491'],
  '[{"s":"trendyol","p":119},{"s":"hepsiburada","p":112},{"s":"gratis","p":109},{"s":"eve-shop","p":124}]',
  '[{"n":"Nude Pembe","h":"#D8A7A0"},{"n":"Mürdüm","h":"#6B2D4A"}]');

select pg_temp.demo_product('demo-fondoten', 'maybelline', 'fondoten', 'Demo Mat Bitişli Fondöten',
  'Orta-yüksek kapatıcılık, yağlı ciltler için. (Demo ürün)', 30, 'ml', false, false, false,
  array['AQUA','CYCLOPENTASILOXANE','DIMETHICONE','GLYCERIN','TITANIUM DIOXIDE','PHENOXYETHANOL','METHYLPARABEN','PARFUM','CI 77491','CI 77499'],
  '[{"s":"trendyol","p":329},{"s":"watsons","p":349},{"s":"rossmann","p":315},{"s":"amazon-tr","p":299,"ship":29.99}]',
  '[{"n":"110 Porselen","h":"#F1D3BC"},{"n":"128 Açık Bej","h":"#E3BC9A"},{"n":"220 Bej","h":"#D2A27B"},{"n":"330 Bal","h":"#B9825A"}]');

select pg_temp.demo_product('demo-maskara', 'loreal-paris', 'maskara', 'Demo Hacim Veren Maskara',
  'Topaklanmayan, yoğun siyah maskara. (Demo ürün)', 9.5, 'ml', false, false, false,
  array['AQUA','CERA ALBA','CETEARYL ALCOHOL','PANTHENOL','PHENOXYETHANOL','PROPYLPARABEN','CI 77499'],
  '[{"s":"trendyol","p":289},{"s":"gratis","p":269},{"s":"watsons","p":279},{"s":"sephora","p":299},{"s":"boyner","p":305}]');

select pg_temp.demo_product('demo-niasinamid-serum', 'the-ordinary', 'serum', 'Demo Niasinamid %10 Serum',
  'Gözenek ve leke görünümü için hafif serum. (Demo ürün)', 30, 'ml', true, true, false,
  array['AQUA','NIACINAMIDE','GLYCERIN','SODIUM HYALURONATE','PHENOXYETHANOL'],
  '[{"s":"trendyol","p":459},{"s":"sephora","p":495},{"s":"hepsiburada","p":449},{"s":"n11","p":439,"ship":34.9}]');

select pg_temp.demo_product('demo-retinol-serum', 'the-ordinary', 'serum', 'Demo Retinol %0.5 Serum',
  'Gece kullanımı için retinol serumu. (Demo ürün)', 30, 'ml', true, true, false,
  array['CAPRYLIC/CAPRIC TRIGLYCERIDE','RETINOL','TOCOPHEROL'],
  '[{"s":"trendyol","p":529},{"s":"sephora","p":569},{"s":"hepsiburada","p":519}]');

select pg_temp.demo_product('demo-nemlendirici', 'cerave', 'nemlendirici', 'Demo Nemlendirici Krem',
  'Kuru ve hassas ciltler için parfümsüz krem. (Demo ürün)', 50, 'ml', false, false, false,
  array['AQUA','GLYCERIN','CETEARYL ALCOHOL','CAPRYLIC/CAPRIC TRIGLYCERIDE','SODIUM HYALURONATE','PANTHENOL','PHENOXYETHANOL'],
  '[{"s":"trendyol","p":389},{"s":"watsons","p":409},{"s":"rossmann","p":379},{"s":"amazon-tr","p":369}]');

select pg_temp.demo_product('demo-gunes-kremi', 'la-roche-posay', 'yuz-gunes', 'Demo SPF 50+ Yüz Güneş Kremi',
  'Hafif dokulu, yüksek korumalı güneş kremi. (Demo ürün)', 50, 'ml', false, false, false,
  array['AQUA','ALCOHOL DENAT.','GLYCERIN','TITANIUM DIOXIDE','ZINC OXIDE','DIMETHICONE','PARFUM','TOCOPHEROL'],
  '[{"s":"trendyol","p":699},{"s":"hepsiburada","p":679},{"s":"watsons","p":729},{"s":"eve-shop","p":689}]');

select pg_temp.demo_product('demo-body-mist', 'farmasi', 'body-mist', 'Demo Vanilya Body Mist',
  'Tatlı vanilya kokulu vücut spreyi. (Demo ürün)', 200, 'ml', false, true, true,
  array['AQUA','ALCOHOL DENAT.','PARFUM','LIMONENE','LINALOOL'],
  '[{"s":"trendyol","p":179},{"s":"n11","p":169},{"s":"hepsiburada","p":185}]');

select pg_temp.demo_product('demo-sampuan', 'loreal-paris', 'sampuan', 'Demo Onarıcı Şampuan',
  'Yıpranmış saçlar için onarıcı şampuan. (Demo ürün)', 400, 'ml', false, false, false,
  array['AQUA','SODIUM LAURETH SULFATE','GLYCERIN','DIMETHICONE','PANTHENOL','PARFUM','DMDM HYDANTOIN'],
  '[{"s":"trendyol","p":149},{"s":"gratis","p":139},{"s":"rossmann","p":145},{"s":"watsons","p":152}]');

select pg_temp.demo_product('demo-el-kremi', 'nivea', 'el-ayak', 'Demo Lanolinli El Kremi',
  'Çok kuru eller için yoğun bakım. (Demo ürün)', 75, 'ml', false, false, false,
  array['AQUA','GLYCERIN','LANOLIN','CETEARYL ALCOHOL','LAVANDULA ANGUSTIFOLIA OIL','PHENOXYETHANOL'],
  '[{"s":"gratis","p":89},{"s":"watsons","p":94},{"s":"rossmann","p":92},{"s":"trendyol","p":99}]');

select pg_temp.demo_product('demo-oje', 'pastel', 'oje', 'Demo Hızlı Kuruyan Oje',
  'Tek katta kapatan, hızlı kuruyan oje. (Demo ürün)', 13, 'ml', true, true, false,
  array['PARFUM'],
  '[{"s":"gratis","p":59},{"s":"trendyol","p":64},{"s":"watsons","p":62}]',
  '[{"n":"Pudra","h":"#E8C4C0"},{"n":"Bordo","h":"#5E1224"}]');

-- Demo fiyat geçmişi (yalnızca fiyat geçmişi grafiğini denemek için, uydurma)
insert into public.price_history (product_id, store_id, price, recorded_at)
select p.id, s.id, v.price, now() - make_interval(days => v.days_ago)
  from (values
    ('demo-mat-ruj', 'gratis', 95, 60), ('demo-mat-ruj', 'gratis', 89, 35), ('demo-mat-ruj', 'gratis', 82, 12),
    ('demo-mat-ruj', 'trendyol', 110, 60), ('demo-mat-ruj', 'trendyol', 100, 20),
    ('demo-fondoten', 'rossmann', 289, 70), ('demo-fondoten', 'rossmann', 339, 40), ('demo-fondoten', 'trendyol', 329, 70)
  ) as v(slug, store, price, days_ago)
  join public.products p on p.slug = v.slug
  join public.stores s on s.slug = v.store;

-- Demo parfümler ve koku notaları (uydurma)
select pg_temp.demo_product('demo-cicek-parfum', 'farmasi', 'kadin-parfum', 'Demo Çiçek Bahçesi EDP',
  'Gül ve yasemin ağırlıklı, yumuşak çiçeksi parfüm. (Demo ürün)', 50, 'ml', false, true, false,
  array['ALCOHOL DENAT.','PARFUM','AQUA','LINALOOL','LIMONENE'],
  '[{"s":"trendyol","p":449},{"s":"hepsiburada","p":429},{"s":"boyner","p":469}]');
select pg_temp.demo_product('demo-odunsu-parfum', 'golden-rose', 'kadin-parfum', 'Demo Sandal Ağacı EDP',
  'Sıcak, odunsu ve hafif baharatlı akşam parfümü. (Demo ürün)', 50, 'ml', false, true, false,
  array['ALCOHOL DENAT.','PARFUM','AQUA','LINALOOL'],
  '[{"s":"trendyol","p":389},{"s":"gratis","p":359},{"s":"n11","p":372}]');

update public.products set notes_top = '{portakal}', notes_heart = '{yasemin}', notes_base = '{vanilya,misk}', fragrance_family = 'gurme' where slug = 'demo-body-mist';
update public.products set notes_top = '{bergamot,armut}', notes_heart = '{gül,yasemin}', notes_base = '{misk,vanilya}', fragrance_family = 'ciceksi' where slug = 'demo-cicek-parfum';
update public.products set notes_top = '{pembe biber,bergamot}', notes_heart = '{lavanta,iris}', notes_base = '{sandal ağacı,sedir,misk}', fragrance_family = 'odunsu' where slug = 'demo-odunsu-parfum';
