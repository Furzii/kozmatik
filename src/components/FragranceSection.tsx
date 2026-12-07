import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { fetchSimilarFragrances } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import type { ProductDetail, ProductSummary } from '@/lib/types';
import { ProductTile } from './ProductCard';
import { Card, SectionHeader, Text } from './ui';

export const FAMILIES: Record<string, string> = {
  ciceksi: 'Çiçeksi',
  odunsu: 'Odunsu',
  amber: 'Amber / oryantal',
  taze: 'Taze / narenciye',
  gurme: 'Gurme / tatlı',
  aromatik: 'Aromatik',
  meyveli: 'Meyveli',
};

const cap = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);

/** Parfüm ve body mist ürünlerinde koku piramidi ve benzer kokular */
export function FragranceSection({ product }: { product: ProductDetail }) {
  const { colors, radius } = useTheme();
  const [similar, setSimilar] = useState<(ProductSummary & { shared: string[] })[]>([]);
  const has = product.notes_top.length + product.notes_heart.length + product.notes_base.length > 0;

  useEffect(() => {
    if (!has) return;
    fetchSimilarFragrances(product.id).then(setSimilar).catch(() => setSimilar([]));
  }, [product.id, has]);

  if (!has) return null;

  const layer = (title: string, hint: string, notes: string[]) =>
    notes.length ? (
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <View style={{ width: 70 }}>
          <Text variant="label">{title}</Text>
          <Text variant="caption" muted>
            {hint}
          </Text>
        </View>
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {notes.map((n) => (
            <Pressable
              key={n}
              onPress={() => router.push({ pathname: '/note', params: { n } })}
              style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.primarySoft }}
            >
              <Text variant="caption" color={colors.accent}>
                {cap(n)}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    ) : null;

  return (
    <View style={{ gap: 12 }}>
      <SectionHeader title="Koku notaları" />
      <Card style={{ gap: 14 }}>
        {product.fragrance_family && (
          <Text variant="caption" muted>
            Koku ailesi: <Text variant="caption">{FAMILIES[product.fragrance_family] ?? product.fragrance_family}</Text>
          </Text>
        )}
        {layer('Üst', 'ilk izlenim', product.notes_top)}
        {layer('Orta', 'kalbi', product.notes_heart)}
        {layer('Alt', 'kalıcı iz', product.notes_base)}
        <Text variant="caption" muted>
          Bir notaya dokun, o notayı taşıyan diğer ürünleri gör.
        </Text>
      </Card>
      {similar.length > 0 && (
        <View>
          <SectionHeader title="Benzer kokular" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
            {similar.map((p) => (
              <View key={p.id} style={{ gap: 4 }}>
                <ProductTile product={p} />
                <Text variant="caption" muted numberOfLines={2} style={{ width: 150 }}>
                  Ortak: {p.shared.map(cap).join(', ')}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}
