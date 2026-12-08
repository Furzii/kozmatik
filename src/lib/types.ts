export type SkinType = 'kuru' | 'yagli' | 'karma' | 'normal' | 'hassas';
export type SkinTone = 'cok_acik' | 'acik' | 'orta' | 'bugday' | 'esmer' | 'koyu';
export type Undertone = 'sicak' | 'soguk' | 'notr';
export type HairType = 'duz' | 'dalgali' | 'kivircik' | 'kabarik';
export type ListKind = 'wishlist' | 'favorites' | 'custom';
export type SortOption = 'relevance' | 'price_asc' | 'price_desc' | 'rating' | 'newest';

export interface Profile {
  id: string;
  display_name: string;
  username: string | null;
  avatar_url: string | null;
  role: 'user' | 'admin';
  skin_types: SkinType[];
  skin_tone: SkinTone | null;
  undertone: Undertone | null;
  skin_concerns: string[];
  hair_type: HairType | null;
  prefers_vegan: boolean;
  prefers_cruelty_free: boolean;
  prefers_halal: boolean;
  prefers_organic: boolean;
  is_pregnant: boolean;
  hide_unsuitable: boolean;
  budget_max: number | null;
  onboarding_completed: boolean;
  expert_title?: string | null;
  color_season?: 'ilkbahar' | 'yaz' | 'sonbahar' | 'kis' | null;
}

export interface Allergen {
  id: number;
  code: string;
  name: string;
  description: string;
}

export interface Category {
  id: number;
  parent_id: number | null;
  slug: string;
  name: string;
  icon: string;
}

/** search_products fonksiyonunun döndürdüğü satır */
export interface ProductSummary {
  id: string;
  name: string;
  brand_name: string;
  category_id: number;
  image_url: string | null;
  avg_rating: number;
  review_count: number;
  min_price: number | null;
  max_price: number | null;
  min_price_store: string | null;
  store_count: number;
  is_suitable: boolean;
  conflict_count: number;
}

export interface Store {
  id: number;
  name: string;
  slug: string;
  brand_color: string | null;
}

export interface ProductPrice {
  id: number;
  price: number;
  old_price: number | null;
  regular_price: number | null;
  price_note: string | null;
  shipping_fee: number;
  url: string;
  in_stock: boolean;
  updated_at: string;
  store: Store;
}

export interface Ingredient {
  id: number;
  inci_name: string;
  common_name: string | null;
  description: string;
  comedogenic_rating: number | null;
}

export interface ProductIngredient {
  position: number;
  ingredient: Ingredient;
}

export interface Shade {
  id: number;
  name: string;
  hex: string | null;
}

export interface ProductDetail {
  id: string;
  name: string;
  description: string;
  size_value: number | null;
  size_unit: 'ml' | 'g' | 'adet' | null;
  image_urls: string[];
  is_vegan: boolean;
  is_cruelty_free: boolean;
  is_halal: boolean;
  is_organic: boolean;
  is_pregnancy_safe: boolean | null;
  notes_top: string[];
  notes_heart: string[];
  notes_base: string[];
  fragrance_family: string | null;
  recall_note: string | null;
  avg_rating: number;
  review_count: number;
  brand: { id: number; name: string; is_local: boolean };
  category: { id: number; name: string };
  shades: Shade[];
  ingredients: ProductIngredient[];
  prices: ProductPrice[];
}

export interface Conflict {
  allergen_code: string;
  allergen_name: string;
  ingredient_name: string;
}

export interface PublicProfile {
  id: string;
  display_name: string;
  username: string | null;
  avatar_url: string | null;
  skin_types: SkinType[];
  expert_title?: string | null;
}

export interface Review {
  id: string;
  product_id: string;
  user_id: string;
  rating: number;
  title: string;
  body: string;
  photo_urls: string[];
  reviewer_skin_types: SkinType[];
  helpful_count: number;
  created_at: string;
  author?: PublicProfile;
}
