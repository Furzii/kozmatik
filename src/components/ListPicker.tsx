import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { addToList, createList, fetchMyLists, removeFromList, type UserList } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import { Sheet } from './ListModals';
import { Button, Input, Text, type IconName } from './ui';

const DEFAULTS: { kind: 'wishlist' | 'favorites' | 'bag'; name: string; icon: IconName; hint: string }[] = [
  { kind: 'wishlist', name: 'İstediklerim', icon: 'heart', hint: 'Almak istediklerin' },
  { kind: 'favorites', name: 'Favorilerim', icon: 'star', hint: 'Tekrar tekrar aldıkların' },
  { kind: 'bag', name: 'Çantam', icon: 'bag-handle', hint: 'Şu an kullandıkların, ürün ömrü takibiyle' },
];

/** Ürünü bir veya birden fazla listeye ekleme penceresi */
export function ListPicker({ productId, visible, onClose }: { productId: string; visible: boolean; onClose: () => void }) {
  const { colors, radius } = useTheme();
  const { session, wishlistIds, favoriteIds, bagIds, toggleList } = useAuth();
  const [custom, setCustom] = useState<UserList[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const userId = session?.user.id;

  const load = () => {
    if (!userId) return;
    setCustom(null);
    fetchMyLists(userId)
      .then((ls) => setCustom(ls.filter((l) => l.kind === 'custom')))
      .catch((e: Error) => {
        setCustom([]);
        Alert.alert('Listeler yüklenemedi', e.message);
      });
  };

  const has = (kind: string) =>
    (kind === 'wishlist' ? wishlistIds : kind === 'favorites' ? favoriteIds : bagIds).has(productId);

  const toggleCustom = async (l: UserList) => {
    const inList = l.list_items.some((i) => i.product_id === productId);
    setBusy(l.id);
    try {
      if (inList) await removeFromList(l.id, productId);
      else await addToList(l.id, productId);
      setCustom((prev) =>
        prev!.map((x) =>
          x.id !== l.id
            ? x
            : {
                ...x,
                list_items: inList
                  ? x.list_items.filter((i) => i.product_id !== productId)
                  : [...x.list_items, { product_id: productId, target_price: null, priority: 2, opened_at: null, pao_months: null, running_low: false, created_at: new Date().toISOString() }],
              },
        ),
      );
    } catch (e) {
      Alert.alert('Güncellenemedi', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const row = (key: string, checked: boolean, left: ReactNode, title: string, hint: string | undefined, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      disabled={busy !== null}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: radius.md,
        backgroundColor: checked ? colors.primarySoft : colors.cardAlt,
      }}
    >
      {left}
      <View style={{ flex: 1 }}>
        <Text variant="label">{title}</Text>
        {hint ? (
          <Text variant="caption" muted>
            {hint}
          </Text>
        ) : null}
      </View>
      {busy === key ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <Ionicons name={checked ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={colors.accent} />
      )}
    </Pressable>
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      onShow={() => {
        setCreating(false);
        setNewName('');
        load();
      }}
    >
        <Text variant="title">Listeye ekle</Text>
        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 8 }}>
          {DEFAULTS.map((d) =>
            row(
              d.kind,
              has(d.kind),
              <Ionicons name={d.icon} size={20} color={colors.accent} />,
              d.name,
              d.hint,
              async () => {
                setBusy(d.kind);
                try {
                  await toggleList(productId, d.kind);
                } catch (e) {
                  Alert.alert('Güncellenemedi', (e as Error).message);
                } finally {
                  setBusy(null);
                }
              },
            ),
          )}
          {custom === null ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: 8 }} />
          ) : (
            custom.map((l) =>
              row(
                l.id,
                l.list_items.some((i) => i.product_id === productId),
                <Text style={{ fontSize: 20 }}>{l.emoji ?? '📝'}</Text>,
                l.name,
                `${l.list_items.length} ürün${l.is_public ? ' · paylaşılıyor' : ''}`,
                () => toggleCustom(l),
              ),
            )
          )}
        </ScrollView>
      {creating ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Input value={newName} onChangeText={setNewName} placeholder="Yeni liste adı" maxLength={60} autoFocus />
          </View>
          <Button
            title="Ekle"
            loading={busy === 'new'}
            onPress={async () => {
              if (!userId || !newName.trim()) return;
              setBusy('new');
              try {
                const created = await createList(userId, newName, '🎁');
                await addToList(created.id, productId);
                setCreating(false);
                setNewName('');
                load();
              } catch (e) {
                Alert.alert('Liste oluşturulamadı', (e as Error).message);
              } finally {
                setBusy(null);
              }
            }}
          />
        </View>
      ) : (
        <Button title="Yeni liste oluştur" icon="add" variant="secondary" onPress={() => setCreating(true)} />
      )}
      <Button title="Tamam" onPress={onClose} />
    </Sheet>
  );
}
