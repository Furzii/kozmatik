import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, Share, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BagItemModal, ListFormModal, TargetPriceModal } from '@/components/ListModals';
import { ProductRow } from '@/components/ProductCard';
import { SmartCart } from '@/components/SmartCart';
import { Button, Card, EmptyState, ErrorBox, Text, type IconName } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import {
  createList,
  deleteList,
  fetchMyLists,
  rotateShareToken,
  searchProducts,
  shareUrl,
  updateList,
  updateListItem,
  type ListItemRow,
  type UserList,
} from '@/lib/api';
import { expiryInfo, expiryLabel } from '@/lib/bag';
import { syncBagReminders } from '@/lib/reminders';
import { formatPrice } from '@/lib/format';
import { useTheme } from '@/lib/theme';
import type { ProductSummary } from '@/lib/types';

type Selected = 'wishlist' | 'favorites' | 'bag' | string; // özel listeler için liste id'si

const DEFAULTS: { key: 'wishlist' | 'favorites' | 'bag'; name: string; icon: IconName }[] = [
  { key: 'wishlist', name: 'İstediklerim', icon: 'heart' },
  { key: 'favorites', name: 'Favorilerim', icon: 'star' },
  { key: 'bag', name: 'Çantam', icon: 'bag-handle' },
];

function MiniChip({ icon, label, active, tone, onPress }: { icon: IconName; label: string; active?: boolean; tone?: 'ok' | 'warn' | 'soon'; onPress?: () => void }) {
  const { colors, radius } = useTheme();
  const bg = tone === 'ok' ? colors.successBg : tone === 'warn' ? colors.warningBg : active ? colors.accent : colors.cardAlt;
  const fg = tone === 'ok' ? colors.success : tone === 'warn' ? colors.warning : active ? colors.onAccent : tone === 'soon' ? colors.star : colors.textMuted;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: bg }}
    >
      <Ionicons name={icon} size={14} color={fg} />
      <Text variant="caption" color={fg}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function ListsScreen() {
  const { colors, spacing, radius, fonts } = useTheme();
  const { session, wishlistIds, favoriteIds, bagIds } = useAuth();
  const userId = session?.user.id;

  const [lists, setLists] = useState<UserList[]>([]);
  const [selected, setSelected] = useState<Selected>('wishlist');
  const [products, setProducts] = useState<Map<string, ProductSummary>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [targetFor, setTargetFor] = useState<ProductSummary | null>(null);
  const [bagFor, setBagFor] = useState<ProductSummary | null>(null);
  const [listForm, setListForm] = useState<null | 'new' | 'edit'>(null);

  const isDefault = selected === 'wishlist' || selected === 'favorites' || selected === 'bag';
  const list = lists.find((l) => (isDefault ? l.kind === selected : l.id === selected)) ?? null;

  // Varsayılan listelerde, kalp/yıldız anında tepki versin diye ürünleri bağlamdan al
  const ids = useMemo(() => {
    if (selected === 'wishlist') return [...wishlistIds];
    if (selected === 'favorites') return [...favoriteIds];
    if (selected === 'bag') return [...bagIds];
    return list?.list_items.map((i) => i.product_id) ?? [];
  }, [selected, wishlistIds, favoriteIds, bagIds, list]);
  const idsKey = ids.join(',');

  const load = useCallback(async () => {
    if (!userId) return;
    setError(null);
    try {
      setLists(await fetchMyLists(userId));
      syncBagReminders(userId).catch(() => undefined);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      // Fiyatlar değişmiş olabilir: ekrana her dönüşte listedeki ürünleri tazele
      const wanted = idsKey ? idsKey.split(',') : [];
      if (!wanted.length) return;
      setLoading(true);
      searchProducts({ ids: wanted, limit: 50 })
        .then((res) => {
          if (!active) return;
          setProducts((prev) => {
            const next = new Map(prev);
            res.forEach((p) => next.set(p.id, p));
            return next;
          });
        })
        .catch((e: Error) => active && setError(e.message))
        .finally(() => active && setLoading(false));
      return () => {
        active = false;
      };
    }, [idsKey]),
  );

  const itemOf = (productId: string): ListItemRow | undefined => list?.list_items.find((i) => i.product_id === productId);

  const patchItem = async (productId: string, patch: Partial<ListItemRow>) => {
    if (!list) return;
    await updateListItem(list.id, productId, patch);
    if (list.kind === 'bag' && userId) syncBagReminders(userId).catch(() => undefined);
    setLists((prev) =>
      prev.map((l) =>
        l.id !== list.id ? l : { ...l, list_items: l.list_items.map((i) => (i.product_id === productId ? { ...i, ...patch } : i)) },
      ),
    );
  };

  const visible = ids
    .map((id) => products.get(id))
    .filter((p): p is ProductSummary => !!p)
    .sort((a, b) => {
      if (selected === 'bag') {
        const ea = expiryInfo(itemOf(a.id)?.opened_at ?? null, itemOf(a.id)?.pao_months ?? null).daysLeft ?? 9999;
        const eb = expiryInfo(itemOf(b.id)?.opened_at ?? null, itemOf(b.id)?.pao_months ?? null).daysLeft ?? 9999;
        return ea - eb;
      }
      return (itemOf(a.id)?.priority ?? 2) - (itemOf(b.id)?.priority ?? 2);
    });

  // ---- paylaşım ----
  const share = async () => {
    if (!list) return;
    try {
      if (!list.is_public) {
        await updateList(list.id, { is_public: true });
        setLists((prev) => prev.map((l) => (l.id === list.id ? { ...l, is_public: true } : l)));
      }
      await Share.share({
        message: `${list.emoji ?? ''} ${list.name} listeme göz at, istersen birini bana alabilirsin: ${shareUrl(list.share_token)}`.trim(),
      });
    } catch (e) {
      Alert.alert('Paylaşılamadı', (e as Error).message);
    }
  };

  const stopSharing = () =>
    Alert.alert('Paylaşımı kapat', 'Link artık açılmayacak. Tekrar paylaşırsan yeni bir link oluşur.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Kapat',
        style: 'destructive',
        onPress: async () => {
          try {
            await updateList(list!.id, { is_public: false });
            const token = await rotateShareToken(list!.id);
            setLists((prev) => prev.map((l) => (l.id === list!.id ? { ...l, is_public: false, share_token: token } : l)));
          } catch (e) {
            Alert.alert('Kapatılamadı', (e as Error).message);
          }
        },
      },
    ]);

  const listMenu = () =>
    Alert.alert(list!.name, undefined, [
      { text: 'Adını değiştir', onPress: () => setListForm('edit') },
      {
        text: 'Listeyi sil',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Liste silinsin mi?', 'Listedeki ürünler silinmez, yalnızca liste kaldırılır.', [
            { text: 'Vazgeç', style: 'cancel' },
            {
              text: 'Sil',
              style: 'destructive',
              onPress: async () => {
                try {
                  await deleteList(list!.id);
                  setSelected('wishlist');
                  load();
                } catch (e) {
                  Alert.alert('Silinemedi', (e as Error).message);
                }
              },
            },
          ]),
      },
      { text: 'Vazgeç', style: 'cancel' },
    ]);

  // ---- satır ekleri ----
  const wishlistExtras = (p: ProductSummary) => {
    const it = itemOf(p.id);
    const target = it?.target_price ?? null;
    const hit = target != null && p.min_price != null && Number(p.min_price) <= Number(target);
    const urgent = it?.priority === 1;
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
        <MiniChip
          icon={urgent ? 'flame' : 'flame-outline'}
          label="Çok istiyorum"
          active={urgent}
          onPress={() => patchItem(p.id, { priority: urgent ? 2 : 1 }).catch((e: Error) => Alert.alert('Kaydedilemedi', e.message))}
        />
        {selected === 'wishlist' && (
          <MiniChip
            icon={hit ? 'checkmark-circle' : 'pricetag-outline'}
            tone={hit ? 'ok' : undefined}
            label={target == null ? 'Hedef fiyat koy' : hit ? `Hedefine düştü! (${formatPrice(target)})` : `Hedef: ${formatPrice(target)}`}
            onPress={() => setTargetFor(p)}
          />
        )}
      </View>
    );
  };

  const bagExtras = (p: ProductSummary) => {
    const it = itemOf(p.id);
    const info = expiryInfo(it?.opened_at ?? null, it?.pao_months ?? null);
    const low = !!it?.running_low;
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
        <MiniChip
          icon={info.status === 'expired' ? 'alert-circle' : info.status === 'soon' ? 'hourglass-outline' : 'calendar-outline'}
          tone={info.status === 'expired' ? 'warn' : info.status === 'soon' ? 'soon' : undefined}
          label={expiryLabel(info)}
          onPress={() => setBagFor(p)}
        />
        <MiniChip
          icon={low ? 'battery-dead' : 'battery-half-outline'}
          label={low ? `Bitiyor · en ucuz ${formatPrice(p.min_price)}` : 'Bitmek üzere'}
          active={low}
          onPress={() => patchItem(p.id, { running_low: !low }).catch((e: Error) => Alert.alert('Kaydedilemedi', e.message))}
        />
      </View>
    );
  };

  // ---- üst bilgi kartları ----
  const header = () => {
    const parts: ReactNode[] = [];
    if (error) parts.push(<ErrorBox key="e" message={error} onRetry={load} />);

    if (selected === 'wishlist') {
      const reached = visible.filter((p) => {
        const t = itemOf(p.id)?.target_price;
        return t != null && p.min_price != null && Number(p.min_price) <= Number(t);
      });
      if (reached.length)
        parts.push(
          <Card key="r" style={{ backgroundColor: colors.successBg, borderColor: colors.successBg, flexDirection: 'row', gap: 10 }}>
            <Ionicons name="sparkles" size={20} color={colors.success} />
            <Text color={colors.success} style={{ flex: 1 }}>
              {reached.length === 1 ? `${reached[0].name} hedef fiyatına düştü!` : `${reached.length} ürün hedef fiyatına düştü!`}
            </Text>
          </Card>,
        );
    }

    if (selected === 'bag' && visible.length) {
      const infos = visible.map((p) => expiryInfo(itemOf(p.id)?.opened_at ?? null, itemOf(p.id)?.pao_months ?? null));
      const expired = infos.filter((i) => i.status === 'expired').length;
      const soon = infos.filter((i) => i.status === 'soon').length;
      const low = visible.filter((p) => itemOf(p.id)?.running_low).length;
      parts.push(
        <Card key="b" style={{ gap: 6 }}>
          <Text variant="subtitle">Çantanda {visible.length} ürün var</Text>
          {expired > 0 && <Text color={colors.warning}>{expired} ürünün kullanım süresi doldu, yenilemeni öneririz.</Text>}
          {soon > 0 && <Text color={colors.star}>{soon} ürünün süresi 30 gün içinde doluyor.</Text>}
          {low > 0 && <Text muted>{low} ürün bitmek üzere. Ürüne dokunup en ucuz mağazayı görebilirsin.</Text>}
          {!expired && !soon && !low && <Text muted>Her şey yolunda. Açtığın ürünlerin tarihini girersen süresi dolunca seni uyarırız.</Text>}
        </Card>,
      );
    }

    if ((selected === 'wishlist' || !isDefault) && list) {
      parts.push(
        <View key="s" style={{ flexDirection: 'row', gap: 10 }}>
          <Button title={list.is_public ? 'Linki paylaş' : 'Listeyi paylaş'} icon="share-outline" variant="secondary" onPress={share} style={{ flex: 1 }} />
          {list.is_public && <Button title="Paylaşımı kapat" variant="ghost" onPress={stopSharing} />}
        </View>,
      );
      if (list.is_public)
        parts.push(
          <Text key="sh" variant="caption" muted style={{ marginTop: -4 }}>
            Linki açan kişi listeni görebilir ve "bunu ben alıyorum" diye işaretleyebilir. Kimin neyi aldığını sen görmezsin,
            sürpriz bozulmaz.
          </Text>,
        );
    }

    if ((selected === 'wishlist' || !isDefault) && visible.length) parts.push(<SmartCart key="c" products={visible} />);
    return <View style={{ gap: 12, marginBottom: visible.length ? 16 : 0 }}>{parts}</View>;
  };

  const emptyText: Record<string, [IconName, string, string]> = {
    wishlist: ['heart-outline', 'İstek listen boş', 'Beğendiğin ürünlerde kalbe dokun, burada toplansın.'],
    favorites: ['star-outline', 'Henüz favorin yok', 'Tekrar tekrar aldığın ürünleri ürün sayfasındaki yıldızla favorilerine ekle.'],
    bag: ['bag-handle-outline', 'Çantan boş', 'Kullandığın ürünleri ürün sayfasındaki "Listeye ekle" ile Çantam\'a ekle. Açtığın tarihi girersen süresi dolunca seni uyarırız.'],
  };
  const [eIcon, eTitle, eText] = emptyText[isDefault ? selected : ''] ?? ['list-outline', 'Bu liste boş', 'Ürün sayfasındaki "Listeye ekle" ile bu listeye ürün ekleyebilirsin.'];

  const customLists = lists.filter((l) => l.kind === 'custom');
  const countOf = (key: string) =>
    key === 'wishlist' ? wishlistIds.size : key === 'favorites' ? favoriteIds.size : key === 'bag' ? bagIds.size : 0;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text variant="display" style={{ flex: 1 }}>
            Listelerim
          </Text>
          {!isDefault && list && (
            <Pressable onPress={listMenu} hitSlop={10} style={{ marginRight: 16 }} accessibilityLabel="Liste seçenekleri">
              <Ionicons name="ellipsis-horizontal-circle-outline" size={26} color={colors.accent} />
            </Pressable>
          )}
          <Pressable onPress={() => setListForm('new')} hitSlop={10} accessibilityLabel="Yeni liste">
            <Ionicons name="add-circle" size={30} color={colors.accent} />
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {DEFAULTS.map((d) => {
            const on = selected === d.key;
            return (
              <Pressable
                key={d.key}
                onPress={() => setSelected(d.key)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingVertical: 9,
                  paddingHorizontal: 14,
                  borderRadius: radius.pill,
                  backgroundColor: on ? colors.accent : colors.card,
                  borderWidth: 1,
                  borderColor: on ? colors.accent : colors.border,
                }}
              >
                <Ionicons name={d.icon} size={15} color={on ? colors.onAccent : colors.accent} />
                <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: on ? colors.onAccent : colors.text }}>
                  {d.name} ({countOf(d.key)})
                </Text>
              </Pressable>
            );
          })}
          {customLists.map((l) => {
            const on = selected === l.id;
            return (
              <Pressable
                key={l.id}
                onPress={() => setSelected(l.id)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingVertical: 9,
                  paddingHorizontal: 14,
                  borderRadius: radius.pill,
                  backgroundColor: on ? colors.accent : colors.card,
                  borderWidth: 1,
                  borderColor: on ? colors.accent : colors.border,
                }}
              >
                <Text style={{ fontSize: 14 }}>{l.emoji ?? '📝'}</Text>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: on ? colors.onAccent : colors.text }}>
                  {l.name} ({l.list_items.length})
                </Text>
                {l.is_public && <Ionicons name="link" size={13} color={on ? colors.onAccent : colors.textMuted} />}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={visible}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => (
          <View>
            <ProductRow product={item} />
            {selected === 'bag' ? bagExtras(item) : selected !== 'favorites' ? wishlistExtras(item) : null}
          </View>
        )}
        ItemSeparatorComponent={() => <View style={{ height: 16 }} />}
        contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: 48 }}
        ListHeaderComponent={header()}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: 32 }} />
          ) : (
            <EmptyState icon={eIcon} title={eTitle} text={eText}>
              <Button title="Ürünleri keşfet" variant="secondary" onPress={() => router.push('/(tabs)/search')} />
            </EmptyState>
          )
        }
      />

      <TargetPriceModal
        product={targetFor}
        current={targetFor ? itemOf(targetFor.id)?.target_price ?? null : null}
        onClose={() => setTargetFor(null)}
        onSave={(v) => patchItem(targetFor!.id, { target_price: v })}
      />
      <BagItemModal
        product={bagFor}
        openedAt={bagFor ? itemOf(bagFor.id)?.opened_at ?? null : null}
        pao={bagFor ? itemOf(bagFor.id)?.pao_months ?? null : null}
        onClose={() => setBagFor(null)}
        onSave={(patch) => patchItem(bagFor!.id, patch)}
      />
      <ListFormModal
        visible={listForm !== null}
        title={listForm === 'edit' ? 'Listeyi düzenle' : 'Yeni liste'}
        initialName={listForm === 'edit' ? list?.name ?? '' : ''}
        initialEmoji={listForm === 'edit' ? list?.emoji ?? '🎁' : '🎁'}
        onClose={() => setListForm(null)}
        onSave={async (name, emoji) => {
          if (listForm === 'edit' && list) {
            await updateList(list.id, { name, emoji });
            await load();
          } else if (userId) {
            const created = await createList(userId, name, emoji);
            setLists((prev) => [...prev, created]);
            setSelected(created.id);
          }
        }}
      />
    </SafeAreaView>
  );
}
