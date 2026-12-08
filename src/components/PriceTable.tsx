import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { Pressable, View } from 'react-native';
import { formatPrice, timeAgo, unitPrice } from '@/lib/format';
import { useTheme } from '@/lib/theme';
import type { ProductPrice } from '@/lib/types';
import { Card, Text } from './ui';

/**
 * Mağaza mağaza fiyat listesi. Fiyatlar toplam maliyete (fiyat + kargo) göre sıralı gelir,
 * ilk stoktaki satır en ucuz olarak vurgulanır.
 */
export function PriceTable({
  prices,
  size,
  unit,
}: {
  prices: ProductPrice[];
  size: number | null;
  unit: string | null;
}) {
  const { colors, radius } = useTheme();

  if (!prices.length) {
    return (
      <Card>
        <Text muted>Bu ürün için henüz fiyat bilgisi yok.</Text>
      </Card>
    );
  }

  const inStock = prices.filter((p) => p.in_stock);
  const cheapest = inStock[0];
  const mostExpensive = inStock[inStock.length - 1];
  const saving =
    cheapest && mostExpensive && inStock.length > 1
      ? Number(mostExpensive.price) + Number(mostExpensive.shipping_fee) - (Number(cheapest.price) + Number(cheapest.shipping_fee))
      : 0;
  const lastUpdate = prices.reduce((a, p) => (p.updated_at > a ? p.updated_at : a), prices[0].updated_at);

  return (
    <View style={{ gap: 8 }}>
      {saving > 0 && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: colors.successBg,
            borderRadius: radius.md,
            padding: 12,
          }}
        >
          <Ionicons name="pricetag" size={16} color={colors.success} />
          <Text variant="label" color={colors.success} style={{ flex: 1 }}>
            En ucuz mağaza {cheapest.store.name}: en pahalıya göre {formatPrice(saving)} tasarruf
          </Text>
        </View>
      )}

      {prices.map((p) => {
        const isBest = p === cheapest;
        const total = Number(p.price) + Number(p.shipping_fee);
        const per = unitPrice(Number(p.price), size, unit);
        return (
          <Pressable
            key={p.id}
            onPress={() => Linking.openURL(p.url)}
            accessibilityRole="link"
            accessibilityLabel={`${p.store.name}, ${formatPrice(total)}, mağazaya git`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              backgroundColor: colors.card,
              borderRadius: radius.md,
              padding: 14,
              borderWidth: isBest ? 2 : 1,
              borderColor: isBest ? colors.accent : colors.border,
              opacity: !p.in_stock ? 0.55 : pressed ? 0.85 : 1,
            })}
          >
            <View
              style={{
                width: 10,
                height: 36,
                borderRadius: 4,
                backgroundColor: p.store.brand_color ?? colors.primary,
              }}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text variant="subtitle">{p.store.name}</Text>
                {isBest && (
                  <View style={{ backgroundColor: colors.accent, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                    <Text variant="caption" color={colors.onAccent}>
                      En ucuz
                    </Text>
                  </View>
                )}
              </View>
              <Text variant="caption" muted>
                {!p.in_stock
                  ? 'Stokta yok'
                  : Number(p.shipping_fee) > 0
                    ? `+ ${formatPrice(p.shipping_fee)} kargo`
                    : 'Kargo dahil / ücretsiz'}
                {per ? ` · ${per}` : ''}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              {p.old_price && Number(p.old_price) > Number(p.price) && (
                <Text variant="caption" muted style={{ textDecorationLine: 'line-through' }}>
                  {formatPrice(p.old_price)}
                </Text>
              )}
              <Text variant="subtitle" color={isBest ? colors.accent : colors.text}>
                {formatPrice(p.price)}
              </Text>
              {p.price_note && p.regular_price ? (
                <Text variant="caption" muted style={{ fontSize: 11, textAlign: 'right' }}>
                  {p.price_note}
                  {'\n'}normal {formatPrice(p.regular_price)}
                </Text>
              ) : null}
            </View>
            <Ionicons name="open-outline" size={16} color={colors.textMuted} />
          </Pressable>
        );
      })}

      <Text variant="caption" muted>
        Fiyatlar en son {timeAgo(lastUpdate)} güncellendi. Mağazadaki güncel fiyat farklı olabilir.
      </Text>
    </View>
  );
}
