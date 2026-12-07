-- Kozmatik - "Çantam" liste türü (ayrı dosya: yeni enum değeri ancak işlem bittikten sonra kullanılabilir)
alter type public.list_kind add value if not exists 'bag';
