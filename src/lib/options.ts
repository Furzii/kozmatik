import type { HairType, SkinTone, SkinType, SortOption, Undertone } from './types';

export interface Option<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

export const SKIN_TYPES: Option<SkinType>[] = [
  { value: 'kuru', label: 'Kuru', hint: 'Gerginlik, pullanma olur' },
  { value: 'yagli', label: 'Yağlı', hint: 'Gün içinde parlar' },
  { value: 'karma', label: 'Karma', hint: 'T bölgesi yağlı, yanaklar kuru' },
  { value: 'normal', label: 'Normal', hint: 'Dengeli, sorunsuz' },
  { value: 'hassas', label: 'Hassas', hint: 'Kolay kızarır, tahriş olur' },
];

export const SKIN_TONES: (Option<SkinTone> & { color: string })[] = [
  { value: 'cok_acik', label: 'Çok açık', color: '#F6E0D2' },
  { value: 'acik', label: 'Açık', color: '#EDCBB3' },
  { value: 'orta', label: 'Orta', color: '#D9AA86' },
  { value: 'bugday', label: 'Buğday', color: '#C08E63' },
  { value: 'esmer', label: 'Esmer', color: '#9A6A45' },
  { value: 'koyu', label: 'Koyu', color: '#6B4429' },
];

export const UNDERTONES: Option<Undertone>[] = [
  { value: 'sicak', label: 'Sıcak', hint: 'Bilek damarların yeşilimsi, altın takı yakışır' },
  { value: 'soguk', label: 'Soğuk', hint: 'Damarların mavi-mor, gümüş takı yakışır' },
  { value: 'notr', label: 'Nötr', hint: 'İkisi de yakışır, emin değilsen bunu seç' },
];

export const SKIN_CONCERNS: Option<string>[] = [
  { value: 'akne', label: 'Akne / sivilce' },
  { value: 'leke', label: 'Leke' },
  { value: 'kizariklik', label: 'Kızarıklık' },
  { value: 'gozenek', label: 'Geniş gözenek' },
  { value: 'kirisiklik', label: 'İnce çizgi / kırışıklık' },
  { value: 'kuruluk', label: 'Kuruluk' },
  { value: 'siyah_nokta', label: 'Siyah nokta' },
  { value: 'goz_alti', label: 'Göz altı morluğu' },
];

export const HAIR_TYPES: Option<HairType>[] = [
  { value: 'duz', label: 'Düz' },
  { value: 'dalgali', label: 'Dalgalı' },
  { value: 'kivircik', label: 'Kıvırcık' },
  { value: 'kabarik', label: 'Kabarık / elektriklenen' },
];

export const SORT_OPTIONS: Option<SortOption>[] = [
  { value: 'relevance', label: 'Önerilen' },
  { value: 'price_asc', label: 'En ucuz' },
  { value: 'price_desc', label: 'En pahalı' },
  { value: 'rating', label: 'En yüksek puan' },
  { value: 'newest', label: 'En yeni' },
];

/** Birden fazla değerin etiketlerini virgülle birleştirir: "Karma, hassas" */
export function labelsOf<T extends string>(options: Option<T>[], values: T[] | null | undefined) {
  const labels = (values ?? []).map((v) => labelOf(options, v)).filter(Boolean);
  return labels.map((l, i) => (i === 0 ? l : l.toLocaleLowerCase('tr-TR'))).join(', ');
}

export function labelOf<T extends string>(options: Option<T>[], value: T | null | undefined) {
  return options.find((o) => o.value === value)?.label ?? '';
}

/** KVKK metin sürümü: metin değiştiğinde artırılır ve kullanıcıdan yeniden rıza istenir. */
export const CONSENT_TEXT_VERSION = '2026-12-v1';
