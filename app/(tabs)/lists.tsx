import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProductRow } from '@/components/ProductCard';
import { SmartCart } from '@/components/SmartCart';
import { Button, Card, EmptyState, ErrorBox, Input, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { fetchWishlistItems, searchProducts, updateWishlistItem, type WishlistItem } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import { useTheme } from '@/lib/theme';
import type { ProductSummary } from '@/lib/types';

type Tab = 'wishlist' | 'favorites';

/** Hedef fiyat girme penceresi */
function TargetPriceModal({
  product,
  current,
  onClose,
  onSave,
}: {
  product: ProductSummary | null;
  current: number | null;
  onClose: () => void;
  onSave: (value: number | null) => Promise<void>;
}) {
  const { colors, radius, spacing } = useTheme();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (v: number | null) => {
    setBusy(true);
    try {
      await onSave(v);
      onClose();
    } catch (e) {
      Alert.alert('Kaydedilemedi', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={!!product} transparent animationType="fade" onRequestClose={onClose} onShow={() => setValue(current ? String(current) : '')}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: spacing.xl }}>
          <Pressable onPress={() => undefined} style={{ backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.xl, gap: 14 }}>
            <Text variant="title">Hedef fiyat</Text>
            <Text muted>
              {product?.name}
              {product?.min_price != null ? ` şu an en ucuz ${formatPrice(product.min_price)}.` : ''} Fiyat hedefinin altına
              düşünce listende işaretlenir.
            </Text>
            <Input
              value={value}
              onChangeText={(t) => setValue(t.replace(/[^0-9,.]/g, ''))}
              keyboardType="decimal-pad"
              placeholder="Örn. 70"
              icon="pricetag-outline"
              autoFocus
            />
            <Button
              title="Kaydet"
              loading={busy}
              onPress={() => {
                const n = Number(value.replace(',', '.'));
                if (!n || n <= 0) return Alert.alert('Geçersiz tutar', 'Sıfırdan büyük bir fiyat yaz.');
                save(Math.round(n * 100) / 100);
              }}
            />
            {current != null && <Button title="Hedefi kaldır" variant="ghost" onPress={() => save(null)} />}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default function ListsScreen() {
  const { colors, spacing, radius, fonts } = useTheme();
  const { session, wishlistIds, favoriteIds } = useAuth();
  const userId = session?.user.id;
  const [tab, setTab] = useState<Tab>('wishlist');
  const [items, setItems] = useState<ProductSummary[]>([]);
  const [meta, setMeta] = useState<Map<string, WishlistItem>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ProductSummary | null>(null);

  const ids = [...(tab === 'wishlist' ? wishlistIds : favoriteIds)];
  const idsKey = ids.join(',');

  const loadMeta = useCallback(async () => {
    if (!userId) return;
    const rows = await fetchWishlistItems(userId);
    setMeta(new Map(rows.map((r) => [r.product_id, r])));
  }, [userId]);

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
      Promise.all([searchProducts({ ids: list, limit: 50 }), tab === 'wishlist' ? loadMeta() : Promise.resolve()])
        .then(([res]) => {
          if (!active) return;
          const order = new Map(list.map((id, i) => [id, i]));
          setItems(res.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)));
        })
        .catch((e: Error) => active && setError(e.message))
        .finally(() => active && setLoading(false));
      return () => {
        active = false;
      };
    }, [idsKey, tab, loadMeta]),
  );

  // Kalp kaldırılınca anında düşsün; istek listesinde "çok istiyorum" olanlar üstte
  const visible = items
    .filter((p) => ids.includes(p.id))
    .sort((a, b) => (tab === 'wishlist' ? (meta.get(a.id)?.priority ?? 2) - (meta.get(b.id)?.priority ?? 2) : 0));
  const reached = visible.filter((p) => {
    const t = meta.get(p.id)?.target_price;
    return t != null && p.min_price != null && Number(p.min_price) <= Number(t);
  });

  const update = async (productId: string, patch: { target_price?: number | null; priority?: 1 | 2 }) => {
    if (!userId) return;
    await updateWishlistItem(userId, productId, patch);
    setMeta((prev) => {
      const next = new Map(prev);
      const cur = next.get(productId) ?? { product_id: productId, target_price: null, priority: 2 as const };
      next.set(productId, { ...cur, ...patch } as WishlistItem);
      return next;
    });
  };

  const renderWishlistExtras = (p: ProductSummary) => {
    const m = meta.get(p.id);
    const target = m?.target_price ?? null;
    const hit = target != null && p.min_price != null && Number(p.min_price) <= Number(target);
    const urgent = m?.priority === 1;
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
        <Pressable
          onPress={() => update(p.id, { priority: urgent ? 2 : 1 }).catch((e: Error) => Alert.alert('Kaydedilemedi', e.message))}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingVertical: 6,
            paddingHorizontal: 12,
            borderRadius: radius.pill,
            backgroundColor: urgent ? colors.accent : colors.cardAlt,
          }}
        >
          <Ionicons name={urgent ? 'flame' : 'flame-outline'} size={14} color={urgent ? colors.onAccent : colors.textMuted} />
          <Text variant="caption" color={urgent ? colors.onAccent : colors.textMuted}>
            Çok istiyorum
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setEditing(p)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingVertical: 6,
            paddingHorizontal: 12,
            borderRadius: radius.pill,
            backgroundColor: hit ? colors.successBg : colors.cardAlt,
          }}
        >
          <Ionicons name={hit ? 'checkmark-circle' : 'pricetag-outline'} size={14} color={hit ? colors.success : colors.textMuted} />
          <Text variant="caption" color={hit ? colors.success : colors.textMuted}>
            {target == null ? 'Hedef fiyat koy' : hit ? `Hedefine düştü! (${formatPrice(target)})` : `Hedef: ${formatPrice(target)}`}
          </Text>
        </Pressable>
      </View>
    );
  };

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
        renderItem={({ item }) => (
          <View>
            <ProductRow product={item} />
            {tab === 'wishlist' && renderWishlistExtras(item)}
          </View>
        )}
        ItemSeparatorComponent={() => <View style={{ height: 16 }} />}
        contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: 48 }}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: visible.length ? 16 : 0 }}>
            {error && <ErrorBox message={error} />}
            {tab === 'wishlist' && reached.length > 0 && (
              <Card style={{ backgroundColor: colors.successBg, borderColor: colors.successBg, flexDirection: 'row', gap: 10 }}>
                <Ionicons name="sparkles" size={20} color={colors.success} />
                <Text color={colors.success} style={{ flex: 1 }}>
                  {reached.length === 1
                    ? `${reached[0].name} hedef fiyatına düştü!`
                    : `${reached.length} ürün hedef fiyatına düştü!`}
                </Text>
              </Card>
            )}
            {tab === 'wishlist' && visible.length > 0 && <SmartCart products={visible} />}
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

      <TargetPriceModal
        product={editing}
        current={editing ? meta.get(editing.id)?.target_price ?? null : null}
        onClose={() => setEditing(null)}
        onSave={(v) => update(editing!.id, { target_price: v })}
      />
    </SafeAreaView>
  );
}
