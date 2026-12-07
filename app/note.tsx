import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { ProductRow } from '@/components/ProductCard';
import { EmptyState, ErrorBox } from '@/components/ui';
import { fetchProductsWithNote } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import type { ProductSummary } from '@/lib/types';

/** Belirli bir koku notasını (ör. vanilya) taşıyan ürünler */
export default function NoteScreen() {
  const { n } = useLocalSearchParams<{ n: string }>();
  const { colors, spacing } = useTheme();
  const [items, setItems] = useState<ProductSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const title = n ? n.charAt(0).toLocaleUpperCase('tr-TR') + n.slice(1) : 'Nota';

  useEffect(() => {
    if (!n) return;
    fetchProductsWithNote(n).then(setItems).catch((e: Error) => setError(e.message));
  }, [n]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: `${title} notası` }} />
      {error ? (
        <View style={{ padding: spacing.lg }}>
          <ErrorBox message={error} />
        </View>
      ) : !items ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 48 }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(p) => p.id}
          renderItem={({ item }) => <ProductRow product={item} />}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          contentContainerStyle={{ padding: spacing.lg }}
          ListEmptyComponent={<EmptyState icon="flower-outline" title="Bu notayı taşıyan başka ürün yok" />}
        />
      )}
    </View>
  );
}
