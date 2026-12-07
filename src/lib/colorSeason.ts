/** Mevsim renk analizi: kısa testten mevsim, mevsimin paleti ve ürün renklerinin uyumu */

export type Season = 'ilkbahar' | 'yaz' | 'sonbahar' | 'kis';

export interface QuizAnswer {
  veins: 'warm' | 'cool' | 'neutral';
  jewelry: 'warm' | 'cool' | 'neutral';
  sun: 'tan' | 'burn' | 'both';
  contrast: 'high' | 'medium' | 'low';
  depth: 'light' | 'medium' | 'deep';
}

export const SEASONS: Record<Season, { name: string; text: string; palette: { name: string; hex: string }[]; avoid: string; lips: string }> = {
  ilkbahar: {
    name: 'İlkbahar',
    text: 'Sıcak alt tonlu, aydınlık ve canlı renkler sana çok yakışır.',
    palette: [
      { name: 'Mercan', hex: '#FF7F50' },
      { name: 'Şeftali', hex: '#FFB38A' },
      { name: 'Sıcak pembe', hex: '#F4846D' },
      { name: 'Altın sarısı', hex: '#F5C542' },
      { name: 'Açık turkuaz', hex: '#40C9C0' },
      { name: 'Krem', hex: '#FFF1D6' },
      { name: 'Elma yeşili', hex: '#8DC63F' },
      { name: 'Karamel', hex: '#C68E5F' },
    ],
    avoid: 'Siyah, gri ve çok soğuk, koyu tonlar seni solgun gösterebilir.',
    lips: 'Mercan, şeftali ve sıcak pembe rujlar',
  },
  yaz: {
    name: 'Yaz',
    text: 'Soğuk alt tonlu, yumuşak ve pastel renkler seni ışıltılı gösterir.',
    palette: [
      { name: 'Pudra pembe', hex: '#E8B4C0' },
      { name: 'Lavanta', hex: '#B7A6D9' },
      { name: 'Gül kurusu', hex: '#C98B95' },
      { name: 'Soft mavi', hex: '#8FB3D9' },
      { name: 'Gri mavi', hex: '#7F96A8' },
      { name: 'Nane', hex: '#A8D8C8' },
      { name: 'Ahududu', hex: '#C04B72' },
      { name: 'Yumuşak bordo', hex: '#8C4A5E' },
    ],
    avoid: 'Turuncu, hardal ve çok parlak sıcak renkler seni yorgun gösterebilir.',
    lips: 'Gül kurusu, pudra pembe ve ahududu rujlar',
  },
  sonbahar: {
    name: 'Sonbahar',
    text: 'Sıcak alt tonlu, derin ve toprak renkler sana çok yakışır.',
    palette: [
      { name: 'Kiremit', hex: '#B5523B' },
      { name: 'Hardal', hex: '#D4A017' },
      { name: 'Zeytin', hex: '#708238' },
      { name: 'Bakır', hex: '#B87333' },
      { name: 'Sıcak kahve', hex: '#7B4B2A' },
      { name: 'Somon', hex: '#E9967A' },
      { name: 'Pas', hex: '#B7410E' },
      { name: 'Koyu yeşil', hex: '#2E5E4E' },
    ],
    avoid: 'Buz pembesi, fuşya ve çok soğuk pastel renkler sana uymayabilir.',
    lips: 'Kiremit, tarçın ve sıcak kahve tonlu rujlar',
  },
  kis: {
    name: 'Kış',
    text: 'Soğuk alt tonlu, net, canlı ve kontrastlı renkler seni öne çıkarır.',
    palette: [
      { name: 'Klasik kırmızı', hex: '#C8102E' },
      { name: 'Fuşya', hex: '#D6338A' },
      { name: 'Kraliyet mavisi', hex: '#1F4E9C' },
      { name: 'Siyah', hex: '#111111' },
      { name: 'Saf beyaz', hex: '#FFFFFF' },
      { name: 'Zümrüt', hex: '#00876C' },
      { name: 'Mürdüm', hex: '#5B2245' },
      { name: 'Buz pembe', hex: '#F3C6D3' },
    ],
    avoid: 'Bej, hardal ve soluk toprak renkler seni sönük gösterebilir.',
    lips: 'Klasik kırmızı, fuşya ve mürdüm rujlar',
  },
};

/** Basit kural: alt ton (sıcak/soğuk) + derinlik/kontrast (açık-yumuşak / derin-net) */
export function seasonFromQuiz(a: QuizAnswer): Season {
  let warm = 0;
  if (a.veins === 'warm') warm++;
  if (a.veins === 'cool') warm--;
  if (a.jewelry === 'warm') warm++;
  if (a.jewelry === 'cool') warm--;
  if (a.sun === 'tan') warm += 0.5;
  if (a.sun === 'burn') warm -= 0.5;
  const isWarm = warm > 0 || (warm === 0 && a.jewelry !== 'cool' && a.depth !== 'light');

  let strong = 0; // derin ve kontrastlı → sonbahar/kış
  if (a.contrast === 'high') strong++;
  if (a.contrast === 'low') strong--;
  if (a.depth === 'deep') strong++;
  if (a.depth === 'light') strong--;

  if (isWarm) return strong > 0 ? 'sonbahar' : 'ilkbahar';
  return strong > 0 || (strong === 0 && a.contrast === 'high') ? 'kis' : 'yaz';
}

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** İnsan gözüne yakın basit renk farkı ("redmean" yaklaşımı) */
export function colorDistance(a: string, b: string) {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  const rm = (r1 + r2) / 2;
  const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}

/** Ürün rengi mevsim paletindeki bir renge yeterince yakınsa true */
export function suitsSeason(hex: string | null, season: Season | null | undefined): boolean {
  if (!hex || !season) return false;
  return SEASONS[season].palette.some((p) => colorDistance(hex, p.hex) < 75);
}
