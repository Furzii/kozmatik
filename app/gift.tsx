import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { ProductRow } from '@/components/ProductCard';
import { Button, Chip, ChipRow, EmptyState, ErrorBox, Text } from '@/components/ui';
import { fetchCategoryBySlug, searchProducts } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import type { ProductSummary } from '@/lib/types';

const WHO: { key: string; label: string; interests: string[] }[] = [
  { key: 'anne', label: 'Annem', interests: ['cilt-bakimi', 'parfum', 'hediye-setleri'] },
  { key: 'sevgili', label: 'Sevgilim', interests: ['parfum', 'makyaj', 'hediye-setleri'] },
  { key: 'arkadas', label: 'Arkadaşım', interests: ['makyaj', 'vucut-bakimi'] },
  { key: 'kardes', label: 'Kız kardeşim', interests: ['makyaj', 'sac'] },
  { key: 'kendim', label: 'Kendime', interests: ['cilt-bakimi', 'makyaj'] },
];

const INTERESTS: { slug: string; label: string }[] = [
  { slug: 'makyaj', label: 'Makyaj' },
  { slug: 'cilt-bakimi', label: 'Cilt bakımı' },
  { slug: 'parfum', label: 'Parfüm' },
  { slug: 'sac', label: 'Saç' },
  { slug: 'vucut-bakimi', label: 'Vücut bakımı' },
  { slug: 'hediye-setleri', label: 'Hediye setleri' },
];

const BUDGETS: { value: number | null; label: string }[] = [
  { value: 250, label: '250 TL altı' },
  { value: 500, label: '500 TL altı' },
  { value: 1000, label: '1.000 TL altı' },
  { value: 2000, label: '2.000 TL altı' },
  { value: null, label: 'Fark etmez' },
];

export default function GiftScreen() {
  const { colors, spacing } = useTheme();
  const [who, setWho] = useState<string | null>(null);
  const [budget, setBudget] = useState<number | null>(500);
  const [interests, setInterests] = useState<string[]>([]);
  const [results, setResults] = useState<ProductSummary[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Kişi seçilince ilgi alanlarını öner (kullanıcı değiştirebilir)
  useEffect(() => {
    const w = WHO.find((x) => x.key === who);
    if (w) setInterests(w.interests);
  }, [who]);

  const find = async () => {
    setLoading(true);
    setError(null);
    try {
      const slugs = interests.length ? interests : INTERESTS.map((i) => i.slug);
      const cats = (await Promise.all(slugs.map((s) => fetchCategoryBySlug(s)))).filter((c): c is NonNullable<typeof c> => !!c);
      const lists = await Promise.all(cats.map((c) => searchProducts({ categoryId: c.id, maxPrice: budget, sort: 'rating', limit: 8 })));
      const seen = new Set<string>();
      const merged = lists
        .flat()
        .filter((p) => p.min_price != null && !seen.has(p.id) && seen.add(p.id))
        .sort((a, b) => Number(b.avg_rating) - Number(a.avg_rating) || Number(b.review_count) - Number(a.review_count))
        .slice(0, 20);
      setResults(merged);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const toggle = (slug: string) => setInterests((prev) => (prev.includes(slug) ? prev.filter((x) => x !== slug) : [...prev, slug]));

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: 64 }}>
      <View style={{ gap: 8 }}>
        <Text variant="subtitle">Kime alıyorsun?</Text>
        <ChipRow>
          {WHO.map((w) => (
            <Chip key={w.key} label={w.label} selected={who === w.key} onPress={() => setWho(w.key)} />
          ))}
        </ChipRow>
      </View>
      <View style={{ gap: 8 }}>
        <Text variant="subtitle">Bütçen</Text>
        <ChipRow>
          {BUDGETS.map((b) => (
            <Chip key={b.label} label={b.label} selected={budget === b.value} onPress={() => setBudget(b.value)} />
          ))}
        </ChipRow>
      </View>
      <View style={{ gap: 8 }}>
        <Text variant="subtitle">Neleri sever?</Text>
        <ChipRow>
          {INTERESTS.map((i) => (
            <Chip key={i.slug} label={i.label} selected={interests.includes(i.slug)} onPress={() => toggle(i.slug)} />
          ))}
        </ChipRow>
        <Text variant="caption" muted>
          Hiçbirini seçmezsen tüm kategorilerden öneririz.
        </Text>
      </View>
      <Button title="Hediye öner" icon="gift-outline" onPress={find} loading={loading} />

      {error && <ErrorBox message={error} onRetry={find} />}
      {loading && !results && <ActivityIndicator color={colors.accent} />}
      {results && results.length === 0 && (
        <EmptyState icon="gift-outline" title="Bu bütçeye uygun ürün bulamadık" text="Bütçeyi biraz artırmayı ya da başka ilgi alanları seçmeyi dene." />
      )}
      {results && results.length > 0 && (
        <View style={{ gap: 10 }}>
          <Text variant="title">Önerilerimiz</Text>
          <Text variant="caption" muted style={{ marginTop: -6 }}>
            En beğenilenler önce. Beğendiğini kalbe dokunarak İstediklerim'e ekleyebilir, oradan bir hediye listesine taşıyabilirsin.
          </Text>
          {results.map((p) => (
            <ProductRow key={p.id} product={p} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}
