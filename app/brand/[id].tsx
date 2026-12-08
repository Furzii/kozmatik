import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { ProductRow } from '@/components/ProductCard';
import { Chip, ChipRow, EmptyState, ErrorBox, Loading, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { fetchBrand, type BrandInfo } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import { useTheme } from '@/lib/theme';

type Sort = 'rating' | 'price' | 'reviews';

/** Marka sayfası: markanın tüm ürünleri, sıralama ve "bana uygun" süzgeci */
export default function BrandScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing } = useTheme();
  const { allergenIds } = useAuth();
  const [brand, setBrand] = useState<BrandInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('rating');
  const [onlySuitable, setOnlySuitable] = useState(false);

  const load = useCallback(() => {
    setError(null);
    fetchBrand(Number(id)).then(setBrand).catch((e) => setError((e as Error).message));
  }, [id]);
  useEffect(load, [load]);

  const list = useMemo(() => {
    if (!brand) return [];
    const items = onlySuitable ? brand.products.filter((p) => p.is_suitable) : [...brand.products];
    if (sort === 'price') items.sort((a, b) => (a.min_price ?? Infinity) - (b.min_price ?? Infinity));
    else if (sort === 'reviews') items.sort((a, b) => b.review_count - a.review_count);
    else items.sort((a, b) => b.avg_rating - a.avg_rating || b.review_count - a.review_count);
    return items;
  }, [brand, sort, onlySuitable]);

  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!brand) return <Loading />;

  const prices = brand.products.map((p) => p.min_price).filter((p): p is number => p != null);
  const rated = brand.products.filter((p) => p.review_count > 0);
  const avg = rated.length ? rated.reduce((s, p) => s + Number(p.avg_rating), 0) / rated.length : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: brand.name }} />
      <FlatList
        data={list}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: spacing.lg, gap: 12, paddingBottom: 48 }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md, marginBottom: 4 }}>
            <View style={{ gap: 4 }}>
              <Text variant="display" style={{ fontSize: 30, lineHeight: 38 }}>
                {brand.name}
              </Text>
              <Text muted>
                {[
                  brand.is_local ? '🇹🇷 Yerli marka' : null,
                  `${brand.productCount} ürün`,
                  avg != null ? `ortalama ${avg.toFixed(1).replace('.', ',')} ★` : null,
                  prices.length ? `${formatPrice(Math.min(...prices))} – ${formatPrice(Math.max(...prices))}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            <ChipRow>
              <Chip label="En beğenilen" selected={sort === 'rating'} onPress={() => setSort('rating')} />
              <Chip label="En ucuz" selected={sort === 'price'} onPress={() => setSort('price')} />
              <Chip label="En çok yorum" selected={sort === 'reviews'} onPress={() => setSort('reviews')} />
              {allergenIds.length > 0 && (
                <Chip label="Bana uygun" icon="shield-checkmark-outline" selected={onlySuitable} onPress={() => setOnlySuitable(!onlySuitable)} />
              )}
            </ChipRow>
          </View>
        }
        renderItem={({ item }) => <ProductRow product={item} />}
        ListEmptyComponent={
          <EmptyState
            icon="sparkles-outline"
            title={onlySuitable ? 'Sana uygun ürün bulunamadı' : 'Bu markanın ürünü yok'}
            text={onlySuitable ? 'Bu markanın tüm ürünlerinde alerjenlerinden biri var.' : undefined}
          />
        }
      />
    </View>
  );
}
