import { decode } from 'base64-arraybuffer';
import { supabase } from './supabase';
import { CONSENT_TEXT_VERSION } from './options';
import type {
  Allergen,
  Category,
  Conflict,
  ListKind,
  ProductDetail,
  ProductSummary,
  Profile,
  PublicProfile,
  Review,
  SkinType,
  SortOption,
} from './types';

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

// ---------------------------------------------------------------------
// Katalog
// ---------------------------------------------------------------------

export async function fetchTopCategories(): Promise<Category[]> {
  return check(
    await supabase.from('categories').select('*').is('parent_id', null).order('sort_order'),
  );
}

export async function fetchCategoryBySlug(slug: string): Promise<Category | null> {
  return check(await supabase.from('categories').select('*').eq('slug', slug).maybeSingle()) as Category | null;
}

export interface Campaign {
  id: number;
  title: string;
  description: string;
  starts_on: string;
  ends_on: string;
  url: string | null;
  badge: string | null;
  color: string | null;
  image_url: string | null;
  cta: string | null;
  is_featured: boolean;
  sort_order: number;
  store: { name: string; brand_color: string | null } | null;
}

/** Şu an süren ve 45 gün içinde başlayacak kampanyalar */
export async function fetchCampaigns(): Promise<Campaign[]> {
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10);
  return check(
    await supabase
      .from('campaigns')
      .select('id, title, description, starts_on, ends_on, url, badge, color, image_url, cta, is_featured, sort_order, store:stores(name, brand_color)')
      .gte('ends_on', today)
      .lte('starts_on', soon)
      .order('sort_order')
      .order('starts_on'),
  ) as unknown as Campaign[];
}

/** Yerli markaların ürünleri (puana göre) */
export async function fetchLocalBrandProducts(limit = 10): Promise<ProductSummary[]> {
  const rows = check(
    await supabase.from('products').select('id, brands!inner(is_local)').eq('brands.is_local', true).eq('is_active', true).limit(40),
  ) as { id: string }[];
  return rows.length ? searchProducts({ ids: rows.map((r) => r.id), sort: 'rating', limit }) : [];
}

export async function fetchSubCategories(parentId: number): Promise<Category[]> {
  return check(
    await supabase.from('categories').select('*').eq('parent_id', parentId).order('sort_order'),
  );
}

export interface SearchParams {
  query?: string;
  categoryId?: number | null;
  onlySuitable?: boolean;
  vegan?: boolean;
  crueltyFree?: boolean;
  halal?: boolean;
  maxPrice?: number | null;
  sort?: SortOption;
  limit?: number;
  offset?: number;
  ids?: string[];
}

export async function searchProducts(p: SearchParams = {}): Promise<ProductSummary[]> {
  return check(
    await supabase.rpc('search_products', {
      p_query: p.query?.trim() || null,
      p_category_id: p.categoryId ?? null,
      p_only_suitable: p.onlySuitable ?? false,
      p_vegan: p.vegan ?? false,
      p_cruelty_free: p.crueltyFree ?? false,
      p_halal: p.halal ?? false,
      p_max_price: p.maxPrice ?? null,
      p_sort: p.sort ?? 'relevance',
      p_limit: p.limit ?? 20,
      p_offset: p.offset ?? 0,
      p_ids: p.ids ?? null,
    }),
  );
}

export async function fetchProduct(id: string): Promise<ProductDetail> {
  const data = check(
    await supabase
      .from('products')
      .select(
        `id, name, description, size_value, size_unit, image_urls, is_vegan, is_cruelty_free,
         is_halal, is_organic, is_pregnancy_safe, avg_rating, review_count, notes_top, notes_heart, notes_base, fragrance_family, recall_note,
         brand:brands(id, name, is_local),
         category:categories(id, name),
         shades:product_shades(id, name, hex, sort_order),
         ingredients:product_ingredients(position, ingredient:ingredients(id, inci_name, common_name, description, comedogenic_rating)),
         prices:product_prices(id, price, old_price, regular_price, price_note, shipping_fee, url, in_stock, updated_at, store:stores(id, name, slug, brand_color))`,
      )
      .eq('id', id)
      .single(),
  ) as unknown as ProductDetail;

  data.ingredients.sort((a, b) => a.position - b.position);
  data.shades.sort((a, b) => ((a as any).sort_order ?? 0) - ((b as any).sort_order ?? 0));
  // Toplam maliyete (fiyat + kargo) göre sırala, stokta olmayanlar sona
  data.prices.sort((a, b) => {
    if (a.in_stock !== b.in_stock) return a.in_stock ? -1 : 1;
    return Number(a.price) + Number(a.shipping_fee) - (Number(b.price) + Number(b.shipping_fee));
  });
  return data;
}

export async function fetchSimilarFragrances(productId: string): Promise<(ProductSummary & { shared: string[] })[]> {
  const rows = check(await supabase.rpc('similar_fragrances', { p_product_id: productId, p_limit: 8 })) as { id: string; score: number; shared: string[] }[];
  if (!rows.length) return [];
  const products = await searchProducts({ ids: rows.map((r) => r.id), limit: 20 });
  return rows
    .map((r) => {
      const p = products.find((x) => x.id === r.id);
      return p ? { ...p, shared: r.shared } : null;
    })
    .filter((x): x is ProductSummary & { shared: string[] } => !!x);
}

export async function fetchProductsWithNote(note: string): Promise<ProductSummary[]> {
  const ids = check(await supabase.rpc('products_with_note', { p_note: note })) as string[];
  return ids.length ? searchProducts({ ids, limit: 50, sort: 'rating' }) : [];
}

export interface QuickMatches {
  brands: { id: number; name: string }[];
  ingredients: { id: number; inci_name: string; common_name: string | null }[];
}

/** Arama kutusuna yazılanla eşleşen markalar ve içerikler (ürün sonuçlarının üstünde gösterilir) */
export async function searchBrandsAndIngredients(q: string): Promise<QuickMatches> {
  const term = q.trim().replace(/[%_,()\\]/g, ' ').trim();
  if (term.length < 2) return { brands: [], ingredients: [] };
  const [b, i] = await Promise.all([
    supabase.from('brands').select('id, name').ilike('name', `%${term}%`).order('name').limit(6),
    supabase
      .from('ingredients')
      .select('id, inci_name, common_name')
      .or(`inci_name.ilike.%${term}%,common_name.ilike.%${term}%`)
      .order('inci_name')
      .limit(8),
  ]);
  return { brands: b.data ?? [], ingredients: i.data ?? [] };
}

export interface BrandInfo {
  id: number;
  name: string;
  logo_url: string | null;
  is_local: boolean;
  productCount: number;
  products: ProductSummary[];
}

/** Marka sayfası: markanın tüm ürünleri (puana göre) */
export async function fetchBrand(id: number): Promise<BrandInfo> {
  const brand = check(await supabase.from('brands').select('id, name, logo_url, is_local').eq('id', id).single()) as Omit<
    BrandInfo,
    'products' | 'productCount'
  >;
  const rows = check(
    await supabase.from('products').select('id').eq('brand_id', id).eq('is_active', true).limit(200),
  ) as { id: string }[];
  const products = rows.length ? await searchProducts({ ids: rows.map((r) => r.id), sort: 'rating', limit: 100 }) : [];
  return { ...brand, productCount: rows.length, products };
}

export interface IngredientInfo {
  id: number;
  inci_name: string;
  common_name: string | null;
  description: string;
  comedogenic_rating: number | null;
  allergens: { id: number; name: string }[];
  productCount: number;
  products: ProductSummary[];
}

/** İçerik sayfası: ne işe yarar, hangi alerjen grubunda, hangi ürünlerde var */
export async function fetchIngredient(id: number): Promise<IngredientInfo> {
  const ing = check(
    await supabase
      .from('ingredients')
      .select('id, inci_name, common_name, description, comedogenic_rating, ingredient_allergens(allergen:allergens(id, name))')
      .eq('id', id)
      .single(),
  ) as unknown as Omit<IngredientInfo, 'allergens' | 'products' | 'productCount'> & {
    ingredient_allergens: { allergen: { id: number; name: string } | null }[];
  };
  const rows = check(
    await supabase.from('product_ingredients').select('product_id').eq('ingredient_id', id).limit(300),
  ) as { product_id: string }[];
  const ids = [...new Set(rows.map((r) => r.product_id))];
  const products = ids.length ? await searchProducts({ ids, sort: 'rating', limit: 60 }) : [];
  const { ingredient_allergens, ...rest } = ing;
  return {
    ...rest,
    allergens: ingredient_allergens.map((a) => a.allergen).filter((a): a is { id: number; name: string } => !!a),
    productCount: ids.length,
    products,
  };
}

export async function fetchConflicts(productId: string): Promise<Conflict[]> {
  return check(await supabase.rpc('product_conflicts', { p_product_id: productId }));
}

// ---------------------------------------------------------------------
// Profil, alerjenler, KVKK
// ---------------------------------------------------------------------

export async function fetchMyProfile(userId: string): Promise<Profile | null> {
  const res = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  return check(res) as Profile | null;
}

export async function fetchAllergens(): Promise<Allergen[]> {
  return check(await supabase.from('allergens').select('*').order('sort_order'));
}

export async function fetchMyAllergenIds(userId: string): Promise<number[]> {
  const rows = check(
    await supabase.from('profile_allergens').select('allergen_id').eq('profile_id', userId),
  ) as { allergen_id: number }[];
  return rows.map((r) => r.allergen_id);
}

export async function fetchHealthConsent(userId: string): Promise<boolean> {
  const rows = check(
    await supabase
      .from('consents')
      .select('granted')
      .eq('user_id', userId)
      .eq('consent_type', 'health_data')
      .order('created_at', { ascending: false })
      .limit(1),
  ) as { granted: boolean }[];
  return rows[0]?.granted ?? false;
}

export interface OnboardingData {
  profile: Partial<Profile>;
  allergenIds: number[];
  consents: { terms: boolean; health: boolean; marketing: boolean };
  previousHealthConsent: boolean;
}

export async function saveOnboarding(userId: string, d: OnboardingData) {
  // 1) KVKK rıza kayıtları (yalnızca değişenler eklenir)
  const consentRows: { user_id: string; consent_type: string; granted: boolean; text_version: string }[] = [];
  if (d.consents.terms) {
    consentRows.push({ user_id: userId, consent_type: 'terms', granted: true, text_version: CONSENT_TEXT_VERSION });
  }
  if (d.consents.health !== d.previousHealthConsent) {
    if (!d.consents.health) {
      check(await supabase.rpc('withdraw_health_consent', { p_text_version: CONSENT_TEXT_VERSION }));
    } else {
      consentRows.push({ user_id: userId, consent_type: 'health_data', granted: true, text_version: CONSENT_TEXT_VERSION });
    }
  }
  consentRows.push({
    user_id: userId,
    consent_type: 'marketing',
    granted: d.consents.marketing,
    text_version: CONSENT_TEXT_VERSION,
  });
  check(await supabase.from('consents').insert(consentRows));

  // 2) Profil
  const profile = { ...d.profile, onboarding_completed: true };
  if (!d.consents.health) profile.is_pregnant = false;
  check(await supabase.from('profiles').update(profile).eq('id', userId));

  // 3) Alerjenler (yalnızca sağlık verisi rızası varsa)
  check(await supabase.from('profile_allergens').delete().eq('profile_id', userId));
  if (d.consents.health && d.allergenIds.length) {
    check(
      await supabase
        .from('profile_allergens')
        .insert(d.allergenIds.map((allergen_id) => ({ profile_id: userId, allergen_id }))),
    );
  }
}

export async function updateProfile(userId: string, patch: Partial<Profile>) {
  check(await supabase.from('profiles').update(patch).eq('id', userId));
}

export async function deleteMyAccount() {
  check(await supabase.rpc('delete_my_account'));
  await supabase.auth.signOut();
}

// ---------------------------------------------------------------------
// Listeler
// ---------------------------------------------------------------------

export async function fetchDefaultListProductIds(userId: string, kind: ListKind | 'bag'): Promise<string[]> {
  const rows = check(
    await supabase
      .from('lists')
      .select('list_items(product_id, created_at)')
      .eq('user_id', userId)
      .eq('kind', kind)
      .maybeSingle(),
  ) as { list_items: { product_id: string; created_at: string }[] } | null;
  return (rows?.list_items ?? [])
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((i) => i.product_id);
}

export interface ListItemRow {
  product_id: string;
  target_price: number | null;
  priority: 1 | 2;
  opened_at: string | null;
  pao_months: number | null;
  running_low: boolean;
  created_at: string;
}

export interface UserList {
  id: string;
  kind: ListKind | 'bag';
  name: string;
  emoji: string | null;
  is_public: boolean;
  share_token: string;
  list_items: ListItemRow[];
}

const KIND_ORDER: Record<string, number> = { wishlist: 0, favorites: 1, bag: 2, custom: 3 };

export async function fetchMyLists(userId: string): Promise<UserList[]> {
  const rows = check(
    await supabase
      .from('lists')
      .select('id, kind, name, emoji, is_public, share_token, created_at, list_items(product_id, target_price, priority, opened_at, pao_months, running_low, created_at)')
      .eq('user_id', userId)
      .order('created_at'),
  ) as (UserList & { created_at: string })[];
  return rows.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
}

export async function createList(userId: string, name: string, emoji: string | null): Promise<UserList> {
  return check(
    await supabase
      .from('lists')
      .insert({ user_id: userId, name: name.trim(), emoji, kind: 'custom' })
      .select('id, kind, name, emoji, is_public, share_token, list_items(product_id, target_price, priority, opened_at, pao_months, running_low, created_at)')
      .single(),
  ) as UserList;
}

export async function updateList(listId: string, patch: { name?: string; emoji?: string | null; is_public?: boolean }) {
  check(await supabase.from('lists').update(patch).eq('id', listId));
}

export async function deleteList(listId: string) {
  check(await supabase.from('lists').delete().eq('id', listId));
}

export async function rotateShareToken(listId: string): Promise<string> {
  return check(await supabase.rpc('rotate_share_token', { p_list_id: listId })) as string;
}

export async function addToList(listId: string, productId: string) {
  const res = await supabase.from('list_items').insert({ list_id: listId, product_id: productId });
  if (res.error && res.error.code !== '23505') throw new Error(res.error.message);
}

export async function removeFromList(listId: string, productId: string) {
  check(await supabase.from('list_items').delete().eq('list_id', listId).eq('product_id', productId));
}

export async function updateListItem(
  listId: string,
  productId: string,
  patch: Partial<Pick<ListItemRow, 'target_price' | 'priority' | 'opened_at' | 'pao_months' | 'running_low'>>,
) {
  check(await supabase.from('list_items').update(patch).eq('list_id', listId).eq('product_id', productId));
}

export type DefaultListKind = 'wishlist' | 'favorites' | 'bag';

export const shareUrl = (token: string) => `https://kozmatik.vercel.app/liste#${token}`;

export interface StorePriceRow {
  product_id: string;
  price: number;
  shipping_fee: number;
  url: string;
  store: { id: number; name: string };
}

/** Akıllı sepet için: verilen ürünlerin stoktaki tüm mağaza fiyatları */
export async function fetchStorePrices(productIds: string[]): Promise<StorePriceRow[]> {
  if (!productIds.length) return [];
  return check(
    await supabase
      .from('product_prices')
      .select('product_id, price, shipping_fee, url, store:stores(id, name)')
      .in('product_id', productIds)
      .eq('in_stock', true),
  ) as unknown as StorePriceRow[];
}

export interface PricePoint {
  price: number;
  recorded_at: string;
  store_id: number;
}

export async function fetchPriceHistory(productId: string, days = 90): Promise<PricePoint[]> {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  return check(
    await supabase
      .from('price_history')
      .select('price, recorded_at, store_id')
      .eq('product_id', productId)
      .gte('recorded_at', since)
      .order('recorded_at'),
  ) as PricePoint[];
}

export async function fetchProductIdByBarcode(barcode: string): Promise<string | null> {
  const row = check(
    await supabase.from('products').select('id').eq('barcode', barcode).eq('is_active', true).maybeSingle(),
  ) as { id: string } | null;
  return row?.id ?? null;
}

export async function requestBarcode(barcode: string, userId: string) {
  const res = await supabase.from('barcode_requests').insert({ barcode, user_id: userId });
  // Aynı kişinin aynı barkodu tekrar bildirmesi hata sayılmaz
  if (res.error && res.error.code !== '23505') throw new Error(res.error.message);
}

/** true: listeye eklendi, false: listeden çıkarıldı */
export async function toggleDefaultList(productId: string, kind: DefaultListKind): Promise<boolean> {
  return check(await supabase.rpc('toggle_default_list_item', { p_product_id: productId, p_kind: kind }));
}

// ---------------------------------------------------------------------
// Yorumlar
// ---------------------------------------------------------------------

/** skinTypes verilirse yalnızca bu cilt tiplerinden en az birine sahip yorumcuların yorumları gelir */
export async function fetchReviews(productId: string, skinTypes?: SkinType[] | null): Promise<Review[]> {
  let q = supabase
    .from('reviews')
    .select('*')
    .eq('product_id', productId)
    .eq('status', 'published')
    .order('helpful_count', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(50);
  if (skinTypes?.length) q = q.overlaps('reviewer_skin_types', skinTypes);
  const reviews = check(await q) as Review[];
  if (!reviews.length) return reviews;

  const ids = [...new Set(reviews.map((r) => r.user_id))];
  const authors = check(await supabase.rpc('get_public_profiles', { p_ids: ids })) as PublicProfile[];
  const byId = new Map(authors.map((a) => [a.id, a]));
  return reviews.map((r) => ({ ...r, author: byId.get(r.user_id) }));
}

export async function fetchMyReview(productId: string, userId: string): Promise<Review | null> {
  return check(
    await supabase.from('reviews').select('*').eq('product_id', productId).eq('user_id', userId).maybeSingle(),
  ) as Review | null;
}

export async function fetchMyVotes(reviewIds: string[], userId: string): Promise<Record<string, boolean>> {
  if (!reviewIds.length) return {};
  const rows = check(
    await supabase.from('review_votes').select('review_id, is_helpful').eq('user_id', userId).in('review_id', reviewIds),
  ) as { review_id: string; is_helpful: boolean }[];
  return Object.fromEntries(rows.map((r) => [r.review_id, r.is_helpful]));
}

export async function setVote(reviewId: string, userId: string, helpful: boolean | null) {
  if (helpful === null) {
    check(await supabase.from('review_votes').delete().eq('review_id', reviewId).eq('user_id', userId));
  } else {
    check(
      await supabase
        .from('review_votes')
        .upsert({ review_id: reviewId, user_id: userId, is_helpful: helpful }, { onConflict: 'review_id,user_id' }),
    );
  }
}

export async function reportReview(reviewId: string, userId: string, reason: string) {
  const res = await supabase.from('review_reports').insert({ review_id: reviewId, reporter_id: userId, reason });
  // Aynı yorumu ikinci kez şikâyet etmek hata sayılmaz
  if (res.error && !res.error.message.includes('duplicate')) throw new Error(res.error.message);
}

export async function uploadReviewPhoto(userId: string, base64: string, mimeType = 'image/jpeg') {
  const ext = mimeType.split('/')[1] ?? 'jpg';
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  check(
    await supabase.storage.from('review-photos').upload(path, decode(base64), { contentType: mimeType }),
  );
  return supabase.storage.from('review-photos').getPublicUrl(path).data.publicUrl;
}

export interface ReviewInput {
  rating: number;
  title: string;
  body: string;
  photo_urls: string[];
}

export async function saveReview(productId: string, userId: string, input: ReviewInput, existingId?: string) {
  if (existingId) {
    check(await supabase.from('reviews').update(input).eq('id', existingId));
  } else {
    check(await supabase.from('reviews').insert({ ...input, product_id: productId, user_id: userId }));
  }
}

export async function deleteReview(id: string) {
  check(await supabase.from('reviews').delete().eq('id', id));
}
