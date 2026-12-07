import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { fetchStorePrices } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import { computeSmartCart, type CartPrice } from '@/lib/smartCart';
import { useTheme } from '@/lib/theme';
import type { ProductSummary } from '@/lib/types';
import { Card, Text } from './ui';

/** İstek listesindeki ürünleri en ucuza hangi mağazalardan alacağını gösteren kart */
export function SmartCart({ products }: { products: ProductSummary[] }) {
  const { colors, radius } = useTheme();
  const [prices, setPrices] = useState<CartPrice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ids = products.map((p) => p.id);
  const idsKey = ids.join(',');

  useEffect(() => {
    let active = true;
    fetchStorePrices(idsKey ? idsKey.split(',') : [])
      .then((rows) => {
        if (!active) return;
        setPrices(
          rows.map((r) => ({
            productId: r.product_id,
            storeId: r.store.id,
            storeName: r.store.name,
            price: Number(r.price),
            shipping: Number(r.shipping_fee),
            url: r.url,
          })),
        );
      })
      .catch((e: Error) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [idsKey]);

  const result = useMemo(() => (prices ? computeSmartCart(ids, prices) : null), [prices, idsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const nameOf = (id: string) => products.find((p) => p.id === id)?.name ?? '';

  if (error) {
    return (
      <Card>
        <Text muted>Akıllı sepet hesaplanamadı: {error}</Text>
      </Card>
    );
  }
  if (!result || result.best.baskets.length === 0) return null;

  const { best, bestSingle } = result;
  const singleExtra = bestSingle ? bestSingle.total - best.total : 0;

  return (
    <Card style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="cart" size={20} color={colors.accent} />
        <Text variant="subtitle" style={{ flex: 1 }}>
          Akıllı sepet
        </Text>
      </View>

      <View>
        <Text variant="caption" muted>
          En ucuz toplam ({best.baskets.length} mağaza, kargo dahil)
        </Text>
        <Text variant="title" color={colors.accent}>
          {formatPrice(best.total)}
        </Text>
      </View>

      {best.baskets.map((b) => (
        <View key={b.storeId} style={{ backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: 12, gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text variant="label">
              {b.storeName} · {b.items.length} ürün
            </Text>
            <Text variant="label">{formatPrice(b.total)}</Text>
          </View>
          {b.items.map((i) => (
            <Pressable
              key={i.productId}
              onPress={() => Linking.openURL(i.url)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
              accessibilityRole="link"
            >
              <Text variant="caption" muted style={{ flex: 1 }} numberOfLines={1}>
                {nameOf(i.productId)}
              </Text>
              <Text variant="caption" muted>
                {formatPrice(i.price)}
              </Text>
              <Ionicons name="open-outline" size={13} color={colors.textMuted} />
            </Pressable>
          ))}
          {b.shipping > 0 && (
            <Text variant="caption" muted>
              Kargo: {formatPrice(b.shipping)}
            </Text>
          )}
        </View>
      ))}

      {bestSingle && best.baskets.length > 1 && (
        <Text variant="caption" muted>
          Hepsini tek mağazadan ({bestSingle.storeName}) alırsan {formatPrice(bestSingle.total)} ödersin
          {singleExtra > 0 ? `, yani ${formatPrice(singleExtra)} daha fazla.` : '.'}
        </Text>
      )}
      {!bestSingle && best.baskets.length > 1 && (
        <Text variant="caption" muted>
          Listendeki ürünlerin hepsini satan tek bir mağaza yok.
        </Text>
      )}
      {best.missing.length > 0 && (
        <Text variant="caption" color={colors.warning}>
          {best.missing.length} ürünün şu an hiçbir mağazada fiyatı yok, hesaba katılmadı.
        </Text>
      )}
    </Card>
  );
}
