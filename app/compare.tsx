import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { ProductImage } from '@/components/ProductCard';
import { Stars } from '@/components/Stars';
import { Button, EmptyState, ErrorBox, Loading, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { fetchConflicts, fetchProduct } from '@/lib/api';
import { compareStore, useCompareIds } from '@/lib/compareStore';
import { formatPrice } from '@/lib/format';
import { useTheme } from '@/lib/theme';
import type { Conflict, ProductDetail } from '@/lib/types';

interface Item {
  p: ProductDetail;
  conflicts: Conflict[];
  minPrice: number | null;
  minStore: string | null;
  unit: number | null; // 100 ml/g veya 10 ml/g başına
  unitLabel: string | null;
}

function toItem(p: ProductDetail, conflicts: Conflict[]): Item {
  const stock = p.prices.filter((x) => x.in_stock);
  const best = stock[0] ?? null; // fetchProduct toplam maliyete göre sıralı döner
  const size = p.size_value ? Number(p.size_value) : null;
  const base = size && size >= 50 ? 100 : 10;
  const unit = best && size && p.size_unit !== 'adet' ? (Number(best.price) / size) * base : null;
  return {
    p,
    conflicts,
    minPrice: best ? Number(best.price) : null,
    minStore: best?.store.name ?? null,
    unit,
    unitLabel: unit != null ? `${base} ${p.size_unit}` : null,
  };
}

export default function CompareScreen() {
  const { colors, spacing, radius } = useTheme();
  const { allergenIds } = useAuth();
  const ids = useCompareIds();
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setError(null);
    Promise.all(ids.map(async (id) => toItem(await fetchProduct(id), await fetchConflicts(id))))
      .then((r) => active && setItems(r))
      .catch((e: Error) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [ids]);

  if (error) return <View style={{ padding: spacing.lg }}><ErrorBox message={error} /></View>;
  if (!items) return <Loading />;
  if (items.length < 2) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <EmptyState
          icon="git-compare-outline"
          title="Karşılaştırmak için en az 2 ürün seç"
          text='Ürün sayfalarındaki "Karşılaştır" düğmesiyle en fazla 3 ürün ekleyebilirsin.'
        >
          <Button title="Ürünlere dön" variant="secondary" onPress={() => router.back()} />
        </EmptyState>
      </View>
    );
  }

  const min = (vals: (number | null)[]) => {
    const v = vals.filter((x): x is number => x != null);
    return v.length ? Math.min(...v) : null;
  };
  const bestPrice = min(items.map((i) => i.minPrice));
  const sameUnit = new Set(items.map((i) => i.unitLabel)).size === 1;
  const bestUnit = sameUnit ? min(items.map((i) => i.unit)) : null;
  const bestRating = Math.max(...items.map((i) => Number(i.p.avg_rating)));
  const allIngredients = items.map((i) => new Set(i.p.ingredients.map((x) => x.ingredient.inci_name)));

  const Cell = ({ children, win }: { children: ReactNode; win?: boolean }) => (
    <View
      style={{
        flex: 1,
        padding: 10,
        borderRadius: radius.md,
        backgroundColor: win ? colors.successBg : colors.card,
        borderWidth: 1,
        borderColor: win ? colors.successBg : colors.border,
        gap: 4,
      }}
    >
      {children}
    </View>
  );
  const Row = ({ label, children }: { label: string; children: ReactNode }) => (
    <View style={{ gap: 6 }}>
      <Text variant="caption" muted style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>
        {label}
      </Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>{children}</View>
    </View>
  );
  const yes = (v: boolean) => <Ionicons name={v ? 'checkmark-circle' : 'remove-circle-outline'} size={20} color={v ? colors.success : colors.textMuted} />;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, gap: 18, paddingBottom: 64 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {items.map((i) => (
          <View key={i.p.id} style={{ flex: 1, gap: 6 }}>
            <Pressable onPress={() => router.push(`/product/${i.p.id}`)}>
              <ProductImage uri={i.p.image_urls[0] ?? null} name={i.p.name} size="100%" />
            </Pressable>
            <Text variant="caption" muted numberOfLines={1} style={{ textTransform: 'uppercase' }}>
              {i.p.brand.name}
            </Text>
            <Text variant="label" numberOfLines={3}>
              {i.p.name}
            </Text>
            <Pressable onPress={() => compareStore.remove(i.p.id)} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="close-circle-outline" size={15} color={colors.textMuted} />
              <Text variant="caption" muted>
                Çıkar
              </Text>
            </Pressable>
          </View>
        ))}
      </View>

      <Row label="En ucuz fiyat">
        {items.map((i) => (
          <Cell key={i.p.id} win={i.minPrice != null && i.minPrice === bestPrice}>
            <Text variant="subtitle" color={colors.accent}>
              {formatPrice(i.minPrice)}
            </Text>
            <Text variant="caption" muted>
              {i.minStore ?? 'Stokta yok'}
            </Text>
          </Cell>
        ))}
      </Row>

      <Row label={sameUnit && items[0].unitLabel ? `${items[0].unitLabel} başına` : 'Birim fiyat'}>
        {items.map((i) => (
          <Cell key={i.p.id} win={bestUnit != null && i.unit === bestUnit}>
            <Text variant="label">{i.unit != null ? formatPrice(i.unit) : '—'}</Text>
            <Text variant="caption" muted>
              {i.p.size_value ? `${Number(i.p.size_value)} ${i.p.size_unit}` : 'Miktar yok'}
              {!sameUnit && i.unitLabel ? ` · ${i.unitLabel} başına` : ''}
            </Text>
          </Cell>
        ))}
      </Row>

      <Row label="Puan">
        {items.map((i) => (
          <Cell key={i.p.id} win={Number(i.p.avg_rating) > 0 && Number(i.p.avg_rating) === bestRating}>
            <Stars value={Number(i.p.avg_rating)} size={12} />
            <Text variant="caption" muted>
              {Number(i.p.avg_rating).toFixed(1)} · {i.p.review_count} yorum
            </Text>
          </Cell>
        ))}
      </Row>

      {allergenIds.length > 0 && (
        <Row label="Sana uygun mu?">
          {items.map((i) => (
            <Cell key={i.p.id} win={i.conflicts.length === 0}>
              {i.conflicts.length === 0 ? (
                <Text variant="label" color={colors.success}>
                  Uygun
                </Text>
              ) : (
                <>
                  <Text variant="label" color={colors.warning}>
                    Alerjen var
                  </Text>
                  <Text variant="caption" color={colors.warning}>
                    {[...new Set(i.conflicts.map((c) => c.allergen_name))].join(', ')}
                  </Text>
                </>
              )}
            </Cell>
          ))}
        </Row>
      )}

      <Row label="Vegan · Cruelty-free · Helal">
        {items.map((i) => (
          <Cell key={i.p.id}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {yes(i.p.is_vegan)}
              {yes(i.p.is_cruelty_free)}
              {yes(i.p.is_halal)}
            </View>
          </Cell>
        ))}
      </Row>

      <Row label="Satıldığı mağaza">
        {items.map((i) => (
          <Cell key={i.p.id}>
            <Text variant="label">{i.p.prices.filter((x) => x.in_stock).length}</Text>
          </Cell>
        ))}
      </Row>

      <Row label="Yalnızca bu üründe olan içerikler">
        {items.map((i, idx) => {
          const own = i.p.ingredients
            .map((x) => x.ingredient)
            .filter((ing) => allIngredients.every((set, j) => j === idx || !set.has(ing.inci_name)));
          return (
            <Cell key={i.p.id}>
              <Text variant="caption">
                {own.length ? own.slice(0, 6).map((x) => x.common_name ?? x.inci_name).join(', ') : 'Hepsi diğerlerinde de var'}
                {own.length > 6 ? ` ve ${own.length - 6} tane daha` : ''}
              </Text>
            </Cell>
          );
        })}
      </Row>

      <Button title="Karşılaştırmayı temizle" variant="ghost" onPress={() => { compareStore.clear(); router.back(); }} />
    </ScrollView>
  );
}
