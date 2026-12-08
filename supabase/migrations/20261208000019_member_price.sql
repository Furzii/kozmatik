-- Mağaza üyelik fiyatı (ör. Gratis Gold&Platinum): price = gösterilen fiyat, regular_price = üye olmayanların fiyatı
alter table public.product_prices
  add column regular_price numeric(10,2),
  add column price_note text check (char_length(price_note) <= 60);
