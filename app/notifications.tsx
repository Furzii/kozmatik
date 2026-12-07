import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { Avatar } from '@/components/PostCard';
import { EmptyState, ErrorBox, Text, type IconName } from '@/components/ui';
import { timeAgo } from '@/lib/format';
import { fetchInbox, inboxText, markAllRead, type InboxItem } from '@/lib/inbox';
import { useTheme } from '@/lib/theme';

const ICONS: Record<InboxItem['type'], IconName> = {
  like: 'heart',
  comment: 'chatbubble',
  follow: 'person-add',
  price_target: 'pricetag',
  price_drop: 'trending-down',
  answer: 'chatbubbles',
};

export default function NotificationsScreen() {
  const { colors, spacing, radius } = useTheme();
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await fetchInbox());
      await markAllRead(); // okunmamışlar bu açılışta vurgulu kalır, sonraki açılışta normal görünür
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const open = (n: InboxItem) => {
    if (n.type === 'follow' && n.actor) router.push(`/user/${n.actor.id}`);
    else if (n.post_id) router.push(`/post/${n.post_id}`);
    else if (n.product_id) router.push(`/product/${n.product_id}`);
  };

  if (error) return <View style={{ padding: spacing.lg }}><ErrorBox message={error} onRetry={load} /></View>;
  if (!items) return <ActivityIndicator color={colors.accent} style={{ marginTop: 48 }} />;

  return (
    <FlatList
      style={{ backgroundColor: colors.background }}
      data={items}
      keyExtractor={(n) => String(n.id)}
      contentContainerStyle={{ padding: spacing.lg, gap: 10, paddingBottom: 48 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.accent}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
      renderItem={({ item: n }) => {
        const price = n.type === 'price_target' || n.type === 'price_drop';
        const thumb = n.post_photo ?? n.product_image;
        return (
          <Pressable
            onPress={() => open(n)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              padding: 12,
              borderRadius: radius.lg,
              backgroundColor: n.read_at ? colors.card : colors.primarySoft,
              borderWidth: 1,
              borderColor: n.read_at ? colors.border : colors.primarySoft,
            }}
          >
            <View>
              {n.actor ? (
                <Avatar name={n.actor.display_name} size={42} />
              ) : (
                <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: price ? colors.successBg : colors.cardAlt, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={ICONS[n.type]} size={20} color={price ? colors.success : colors.accent} />
                </View>
              )}
              {n.actor && (
                <View style={{ position: 'absolute', right: -4, bottom: -4, backgroundColor: colors.card, borderRadius: 10, padding: 2 }}>
                  <Ionicons name={ICONS[n.type]} size={13} color={colors.accent} />
                </View>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={3}>{inboxText(n)}</Text>
              <Text variant="caption" muted>
                {timeAgo(n.created_at)}
              </Text>
            </View>
            {thumb ? <Image source={{ uri: thumb }} style={{ width: 44, height: 44, borderRadius: 8 }} /> : null}
          </Pressable>
        );
      }}
      ListEmptyComponent={
        <EmptyState
          icon="notifications-outline"
          title="Henüz bildirimin yok"
          text="Paylaşımların beğenildiğinde, yorum geldiğinde, biri seni takip ettiğinde ve listendeki ürünlerin fiyatı düştüğünde burada göreceksin."
        />
      }
    />
  );
}
