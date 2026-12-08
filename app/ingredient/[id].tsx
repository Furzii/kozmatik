import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { ProductRow } from '@/components/ProductCard';
import { Card, Chip, ChipRow, EmptyState, ErrorBox, Loading, SectionHeader, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { fetchIngredient, type IngredientInfo } from '@/lib/api';
import { useTheme } from '@/lib/theme';

const COMEDOGENIC = ['Gözenek tıkamaz', 'Çok düşük', 'Düşük', 'Orta', 'Yüksek', 'Çok yüksek'];

/** İçerik sözlüğü: ne olduğu, gözenek tıkama derecesi, alerjen grubu ve içeren ürünler */
export default function IngredientScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, radius } = useTheme();
  const { allergenIds } = useAuth();
  const [ing, setIng] = useState<IngredientInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [onlySuitable, setOnlySuitable] = useState(false);

  const load = useCallback(() => {
    setError(null);
    fetchIngredient(Number(id)).then(setIng).catch((e) => setError((e as Error).message));
  }, [id]);
  useEffect(load, [load]);

  const products = useMemo(() => (ing ? (onlySuitable ? ing.products.filter((p) => p.is_suitable) : ing.products) : []), [ing, onlySuitable]);

  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!ing) return <Loading />;

  const mine = ing.allergens.filter((a) => allergenIds.includes(a.id));
  const rating = ing.comedogenic_rating;
  const ratingColor = rating == null ? colors.textMuted : rating >= 3 ? colors.warning : colors.success;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: ing.common_name ?? ing.inci_name }} />
      <FlatList
        data={products}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: spacing.lg, gap: 12, paddingBottom: 48 }}
        ListHeaderComponent={
          <View style={{ gap: spacing.lg, marginBottom: 4 }}>
            <View style={{ gap: 4 }}>
              <Text variant="title">{ing.common_name ?? ing.inci_name}</Text>
              {ing.common_name ? (
                <Text variant="caption" muted>
                  INCI: {ing.inci_name}
                </Text>
              ) : null}
            </View>

            {mine.length > 0 && (
              <Card style={{ flexDirection: 'row', gap: 10, borderColor: colors.warning, backgroundColor: colors.warningBg }}>
                <Ionicons name="alert-circle" size={22} color={colors.warning} />
                <Text style={{ flex: 1 }} color={colors.warning}>
                  Bu içerik alerjen listende var: {mine.map((a) => a.name).join(', ')}. İçeren ürünlerde uyarı görürsün.
                </Text>
              </Card>
            )}

            <Card style={{ gap: 14 }}>
              <Text>{ing.description || 'Bu içerik için henüz açıklama eklenmedi.'}</Text>
              {rating != null && (
                <View style={{ gap: 6 }}>
                  <Text variant="label">Gözenek tıkama derecesi</Text>
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    {[1, 2, 3, 4, 5].map((i) => (
                      <View key={i} style={{ flex: 1, height: 8, borderRadius: radius.sm, backgroundColor: i <= rating ? ratingColor : colors.border }} />
                    ))}
                  </View>
                  <Text variant="caption" color={ratingColor}>
                    {rating}/5 · {COMEDOGENIC[rating]}
                    {rating >= 3 ? ' — akneye eğilimli ciltlerde dikkatli kullan.' : ''}
                  </Text>
                </View>
              )}
              {ing.allergens.length > 0 && (
                <View style={{ gap: 6 }}>
                  <Text variant="label">Alerjen grubu</Text>
                  <ChipRow>
                    {ing.allergens.map((a) => (
                      <Chip key={a.id} label={a.name} tone={mine.some((m) => m.id === a.id) ? 'warning' : 'default'} />
                    ))}
                  </ChipRow>
                </View>
              )}
            </Card>

            <View style={{ gap: 8 }}>
              <SectionHeader title={`İçeren ürünler (${ing.productCount})`} />
              {allergenIds.length > 0 && ing.products.length > 0 && (
                <ChipRow>
                  <Chip label="Yalnızca bana uygun" icon="shield-checkmark-outline" selected={onlySuitable} onPress={() => setOnlySuitable(!onlySuitable)} />
                </ChipRow>
              )}
            </View>
          </View>
        }
        renderItem={({ item }) => <ProductRow product={item} />}
        ListEmptyComponent={<EmptyState icon="flask-outline" title={onlySuitable ? 'Sana uygun ürün yok' : 'Bu içerikle kayıtlı ürün yok'} />}
      />
    </View>
  );
}
