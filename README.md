# Kozmatik

Kadınların kullandığı tüm kozmetik ürünlerini mağaza mağaza karşılaştıran, kişisel alerjen kontrolü yapan ve gerçek kullanıcı yorumlarını cilt tipine göre süzen mobil uygulama.

Bu klasör **Faz 1**'in ilk sürümüdür: veritabanı şeması ve uygulamanın temel ekranları.

## Teknoloji

- **Mobil:** React Native (Expo SDK 54), Expo Router, TypeScript
- **Backend:** Supabase (PostgreSQL, Auth, Storage)

## Telefonda deneme (iPhone, test kurulumu)

Her `main` güncellemesinde GitHub Actions uygulamayı derler (`.github/workflows/adhoc.yml`), Apple hesabındaki kayıtlı iPhone'lar için imzalar ve kurulum dosyasını Supabase'e yükler. Kurulum sayfası: `https://kozmatik.vercel.app/kur#<yükleme-anahtarı>` (Safari ile açılır).

Gerekli GitHub secret'ları: `ASC_KEY_P8` (App Store Connect API anahtarı) ve `KOZMATIK_UPLOAD_TOKEN`.

Canlı Supabase projesi: `eqlhulgaejapgikeeegr` (kozmatik, Frankfurt).

## Kendi bilgisayarında geliştirme

### 1. Supabase projesi

1. [supabase.com](https://supabase.com) üzerinde yeni bir proje aç (bölge olarak Frankfurt yakın ve hızlıdır).
2. **SQL Editor**'de sırasıyla şu dosyaları çalıştır:
   1. `supabase/migrations/20261207000001_init.sql`
   2. `supabase/migrations/20261207000002_storage.sql`
   3. `supabase/seed.sql` (kategoriler, mağazalar, alerjenler ve 12 demo ürün)
3. **Authentication > Providers > Email** açık olsun. Geliştirme sırasında "Confirm email" ayarını kapatırsan kayıt olur olmaz giriş yapabilirsin.
4. **Project Settings > API** sayfasından proje adresini ve anon (publishable) anahtarı kopyala.

Supabase CLI kullanıyorsan aynı dosyalar `supabase db push` ve `supabase db reset` ile de çalışır.

### 2. Uygulama

```bash
cp .env.example .env          # içine Supabase adresini ve anahtarını yaz
npm install
npx expo install --fix        # paket sürümlerini Expo SDK'ya göre hizalar
npx expo start
```

Telefonuna **Expo Go** uygulamasını kurup terminalde çıkan QR kodu okut.

### 3. Yönetim paneli

Panel: **https://kozmatik.vercel.app/admin** (uygulamadaki hesapla giriş yapılır). Ürün, fiyat, renk, görsel, marka ve içerik sözlüğü buradan yönetilir; yorumlar gizlenir veya silinir, şikâyetler kapatılır.

Bir hesabı yönetici yapmak için Supabase SQL Editor'de (rol değiştirmeye karşı koruma olduğu için ilk satır gerekli):

```sql
select set_config('request.jwt.claim.role', 'service_role', false);
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'senin@mailin.com');
```

## Klasör yapısı

```
app/                      Ekranlar (Expo Router: dosya adı = sayfa yolu)
  (auth)/                 Giriş, kayıt, şifremi unuttum
  (tabs)/                 Keşfet, Ara, Listelerim, Profil
  onboarding.tsx          İlk açılış anketi (KVKK + cilt profili + alerjenler)
  profile-edit.tsx        Cilt profilini ve izinleri düzenleme
  product/[id].tsx        Ürün detayı: uygunluk, fiyat karşılaştırma, içerik, yorumlar
  review/[productId].tsx  Yorum yazma (fotoğraflı)
src/
  components/             Ortak arayüz parçaları
  context/AuthContext.tsx Oturum, profil, alerjenler, listeler
  lib/api.ts              Tüm Supabase sorguları
  lib/theme.ts            Renkler, yazı tipleri (açık ve karanlık mod)
supabase/
  migrations/             Veritabanı şeması, güvenlik kuralları (RLS)
  seed.sql                Başlangıç verisi
```

## Veritabanı özeti

| Tablo | İçerik |
| --- | --- |
| `profiles` | Cilt tipi, ton, alt ton, sorunlar, saç tipi, tercihler |
| `profile_allergens` | Kullanıcının alerjenleri (yalnızca sağlık verisi rızası varsa) |
| `consents` | KVKK rıza kayıtları (yalnızca eklenir, değiştirilmez) |
| `products`, `brands`, `categories` | Ürün kataloğu |
| `ingredients`, `ingredient_allergens` | İçerik sözlüğü ve hangi içeriğin hangi alerjen grubuna girdiği |
| `stores`, `product_prices`, `price_history` | Mağazalar, güncel fiyatlar, fiyat geçmişi |
| `reviews`, `review_votes`, `review_reports` | Yorumlar, faydalı oyları, şikâyetler |
| `lists`, `list_items` | İstediklerim, Favorilerim, Çantam (ürün ömrü) ve özel listeler |
| `gift_claims` | Paylaşılan listede "bunu ben alıyorum" işaretleri (liste sahibi görmez) |
| `barcode_requests` | Okutulup katalogda bulunamayan barkodlar |
| `posts`, `post_products`, `post_likes`, `post_comments` | Sosyal akış: fotoğraflı paylaşımlar, ürün etiketleri, beğeni, yorum |
| `follows`, `blocks`, `content_reports` | Takip, engelleme (iki yönlü gizler), paylaşım ve yorum şikâyetleri |
| `moderation_terms` | Yasaklı kelimeler (panelden yönetilir); linkli içerik de engellenir, 3 farklı şikâyette içerik otomatik gizlenir |
| `routine_steps`, `routine_checks` | Sabah/akşam bakım rutini adımları ve günlük işaretler |
| `notifications` | Uygulama içi bildirimler (beğeni, yorum, takip, hedef fiyat, indirim); tetikleyicilerle oluşur |
| `products.notes_*`, `fragrance_family` | Parfüm notaları ve koku ailesi; `similar_fragrances()` benzer kokuları bulur |
| `product_questions`, `product_answers` | Ürün soru-cevap; cevap gelince soran kişiye bildirim |
| `campaigns` | Kampanya takvimi (panelden yönetilir) |
| `profiles.expert_title`, `color_season`, `products.recall_note` | Doğrulanmış uzman unvanı, renk analizi sonucu, ürün geri çağırma uyarısı |

Web sayfaları (`web/`, Vercel): `/kur` test kurulumu, `/admin` yönetim paneli, `/liste#<anahtar>` paylaşılan hediye listesi.

Önemli fonksiyonlar:

- `search_products(...)`: yazım hatasına dayanıklı arama, filtreler, en ucuz fiyat ve kişisel uygunluk
- `product_conflicts(id)`: ürünün kullanıcının alerjenleriyle çakışan içerikleri
- `withdraw_health_consent(...)`: rızayı geri çeker ve alerjen verisini siler
- `delete_my_account()`: hesabı ve tüm verileri siler

Şema yerel PostgreSQL üzerinde test edildi: rızasız alerjen kaydı, rol yükseltme, başkasının yorumunu silme ve başkasının alerjenlerini görme engelleniyor.

## Yayından önce yapılması gerekenler

- `seed.sql` içindeki **DEMO ÜRÜNLER** uydurmadır; gerçek ürün, içerik ve fiyatlarla değiştirilmeli.
- KVKK **Aydınlatma Metni**, **Açık Rıza Metni** ve **Kullanım Koşulları** bir hukukçu tarafından yazılmalı. Metin değişince `src/lib/options.ts` içindeki `CONSENT_TEXT_VERSION` artırılmalı.
- Fiyatlar için mağazaların affiliate programlarına başvurulmalı.
- Google ve Apple ile giriş için mağaza hesapları (Apple Developer, Google Cloud) gerekiyor; hesaplar açıldığında eklenecek.
