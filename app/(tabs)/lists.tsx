import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProductRow } from '@/components/ProductCard';
import { Button, Card, EmptyState, ErrorBox, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { searchProducts } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import { useTheme } from '@/lib/theme';
import type { ProductSummary } from '@/lib/types';

type Tab = 'wishlist' | 'favorites';

export default function ListsScreen() {
  const { colors, spacing, radius, fonts } = useTheme();
  const { wishlistIds, favoriteIds } = useAuth();
  const [tab, setTab] = useState<Tab>('wishlist');
  const [items, setItems] = useState<ProductSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ids = [...(tab === 'wishlist' ? wishlistIds : favoriteIds)];
  const idsKey = ids.join(',');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const list = idsKey ? idsKey.split(',') : [];
      if (!list.length) {
        setItems([]);
        return;
      }
      setLoading(true);
      setError(null);
      searchProducts({ ids: list, limit: 50 })
        .then((res) => {
          if (!active) return;
          // Listeye eklenme sırasını koru
          const order = new Map(list.map((id, i) => [id, i]));
          setItems(res.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)));
        })
        .catch((e: Error) => active && setError(e.message))
        .finally(() => active && setLoading(false));
      return () => {
        active = false;
      };
    }, [idsKey]),
  );

  // Listede kalan ürünlerle güncel durumu göster (kalp kaldırılınca anında düşsün)
  const visible = items.filter((p) => ids.includes(p.id));
  const total = visible.reduce((sum, p) => sum + Number(p.min_price ?? 0), 0);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.md }}>
        <Text variant="display">Listelerim</Text>
        <View style={{ flexDirection: 'row', backgroundColor: colors.cardAlt, borderRadius: radius.pill, padding: 4 }}>
          {(
            [
              ['wishlist', 'İstediklerim', wishlistIds.size],
              ['favorites', 'Favorilerim', favoriteIds.size],
            ] as const
          ).map(([key, label, count]) => (
            <Pressable
              key={key}
              onPress={() => setTab(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === key }}
              style={{
                flex: 1,
                paddingVertical: 10,
                borderRadius: radius.pill,
                alignItems: 'center',
                backgroundColor: tab === key ? colors.card : 'transparent',
              }}
            >
              <Text style={{ fontFamily: fonts.semibold, color: tab === key ? colors.accent : colors.textMuted }}>
                {label} ({count})
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <FlatList
        data={visible}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => <ProductRow product={item} />}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: 48 }}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: visible.length ? 12 : 0 }}>
            {error && <ErrorBox message={error} />}
            {tab === 'wishlist' && visible.length > 1 && (
              <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View>
                  <Text variant="caption" muted>
                    En ucuz fiyatlarla toplam
                  </Text>
                  <Text variant="title" color={colors.accent}>
                    {formatPrice(total)}
                  </Text>
                </View>
                <Text variant="caption" muted style={{ maxWidth: 140, textAlign: 'right' }}>
                  Akıllı sepet hesaplaması Faz 2'de geliyor
                </Text>
              </Card>
            )}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: 32 }} />
          ) : (
            <EmptyState
              icon={tab === 'wishlist' ? 'heart-outline' : 'star-outline'}
              title={tab === 'wishlist' ? 'İstek listen boş' : 'Henüz favorin yok'}
              text={
                tab === 'wishlist'
                  ? 'Beğendiğin ürünlerde kalbe dokun, burada toplansın.'
                  : 'Tekrar tekrar aldığın ürünleri ürün sayfasındaki yıldızla favorilerine ekle.'
              }
            >
              <Button title="Ürünleri keşfet" variant="secondary" onPress={() => router.push('/(tabs)/search')} />
            </EmptyState>
          )
        }
      />
    </SafeAreaView>
  );
}
