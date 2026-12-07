import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { formatPrice, timeAgo } from '@/lib/format';
import { SKIN_TYPES, labelsOf } from '@/lib/options';
import { REPORT_REASONS, deletePost, reportContent, setBlock, setLike, type Post } from '@/lib/social';
import { useTheme } from '@/lib/theme';
import { Card, Text } from './ui';

export function Avatar({ name, size = 38 }: { name: string; size?: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text variant="label" color={colors.accent} style={{ fontSize: size * 0.42 }}>
        {(name || '?').charAt(0).toLocaleUpperCase('tr-TR')}
      </Text>
    </View>
  );
}

/** "..." menüsü: kendi paylaşımında sil, başkasınınkinde şikâyet et / engelle */
export function postMenu(post: Post, userId: string, onDeleted: () => void, onBlocked: () => void) {
  if (post.is_mine) {
    Alert.alert('Paylaşımın', undefined, [
      {
        text: 'Paylaşımı sil',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Silinsin mi?', 'Paylaşım, beğeniler ve yorumlarla birlikte silinir.', [
            { text: 'Vazgeç', style: 'cancel' },
            { text: 'Sil', style: 'destructive', onPress: () => deletePost(post.id).then(onDeleted).catch((e: Error) => Alert.alert('Silinemedi', e.message)) },
          ]),
      },
      { text: 'Vazgeç', style: 'cancel' },
    ]);
    return;
  }
  Alert.alert(post.author.display_name, undefined, [
    {
      text: 'Şikâyet et',
      onPress: () =>
        Alert.alert('Neden şikâyet ediyorsun?', undefined, [
          ...REPORT_REASONS.map((r) => ({
            text: r,
            onPress: () =>
              reportContent({ postId: post.id }, userId, r)
                .then(() => Alert.alert('Teşekkürler', 'Şikâyetin ekibimize iletildi.'))
                .catch((e: Error) => Alert.alert('Gönderilemedi', e.message)),
          })),
          { text: 'Vazgeç', style: 'cancel' as const },
        ]),
    },
    {
      text: `${post.author.display_name} adlı kişiyi engelle`,
      style: 'destructive',
      onPress: () =>
        Alert.alert('Engellensin mi?', 'Birbirinizin paylaşımlarını ve yorumlarını görmezsiniz, takip de kalkar.', [
          { text: 'Vazgeç', style: 'cancel' },
          { text: 'Engelle', style: 'destructive', onPress: () => setBlock(userId, post.author.id, true).then(onBlocked).catch((e: Error) => Alert.alert('Engellenemedi', e.message)) },
        ]),
    },
    { text: 'Vazgeç', style: 'cancel' },
  ]);
}

export function PostCard({
  post,
  onChange,
  onRemove,
  showComments = true,
}: {
  post: Post;
  onChange: (p: Post) => void;
  /** paylaşım silindi ya da yazarı engellendi */
  onRemove: (authorId?: string) => void;
  showComments?: boolean;
}) {
  const { colors, radius } = useTheme();
  const { session } = useAuth();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const userId = session!.user.id;
  const photoW = width - 32 - 2; // ekran kenar boşlukları ve kart çerçevesi
  const skin = labelsOf(SKIN_TYPES, post.author.skin_types);

  const like = async () => {
    const next = !post.liked;
    onChange({ ...post, liked: next, like_count: post.like_count + (next ? 1 : -1) });
    try {
      await setLike(post.id, userId, next);
    } catch (e) {
      onChange(post);
      Alert.alert('Beğenilemedi', (e as Error).message);
    }
  };

  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }}>
        <Pressable onPress={() => router.push(`/user/${post.author.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <Avatar name={post.author.display_name} />
          <View style={{ flex: 1 }}>
            <Text variant="label">{post.author.display_name}</Text>
            <Text variant="caption" muted>
              {skin ? `${skin} cilt · ` : ''}
              {timeAgo(post.created_at)}
            </Text>
          </View>
        </Pressable>
        <Pressable
          onPress={() => postMenu(post, userId, () => onRemove(), () => onRemove(post.author.id))}
          hitSlop={10}
          accessibilityLabel="Seçenekler"
        >
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
        </Pressable>
      </View>

      {post.is_mine && post.status === 'hidden' && (
        <View style={{ flexDirection: 'row', gap: 8, backgroundColor: colors.warningBg, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Ionicons name="eye-off-outline" size={16} color={colors.warning} />
          <Text variant="caption" color={colors.warning} style={{ flex: 1 }}>
            Bu paylaşım şikâyetler nedeniyle gizlendi ve yalnızca sana görünüyor. Ekibimiz inceledikten sonra yeniden yayınlanabilir.
          </Text>
        </View>
      )}

      {post.photo_urls.length > 0 && (
        <View>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / photoW))}
          >
            {post.photo_urls.map((u) => (
              <Pressable key={u} onPress={() => showComments && router.push(`/post/${post.id}`)}>
                <Image source={{ uri: u }} style={{ width: photoW, aspectRatio: 1, backgroundColor: colors.cardAlt }} contentFit="cover" transition={150} />
              </Pressable>
            ))}
          </ScrollView>
          {post.photo_urls.length > 1 && (
            <View style={{ position: 'absolute', bottom: 10, alignSelf: 'center', flexDirection: 'row', gap: 5 }}>
              {post.photo_urls.map((u, i) => (
                <View key={u} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: i === page ? '#fff' : 'rgba(255,255,255,0.5)' }} />
              ))}
            </View>
          )}
        </View>
      )}

      <View style={{ padding: 12, gap: 10 }}>
        {post.body ? <Text>{post.body}</Text> : null}

        {post.products.length > 0 && (
          <View style={{ gap: 6 }}>
            {post.products.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => router.push(`/product/${p.id}`)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: radius.md, backgroundColor: colors.cardAlt }}
              >
                {p.image_url ? (
                  <Image source={{ uri: p.image_url }} style={{ width: 36, height: 36, borderRadius: 8 }} />
                ) : (
                  <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="pricetag" size={16} color={colors.accent} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text variant="caption" muted numberOfLines={1}>
                    {p.brand}
                  </Text>
                  <Text variant="label" numberOfLines={1}>
                    {p.name}
                  </Text>
                </View>
                {p.min_price != null && (
                  <Text variant="label" color={colors.accent}>
                    {formatPrice(p.min_price)}
                  </Text>
                )}
                <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
              </Pressable>
            ))}
          </View>
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
          <Pressable onPress={like} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessibilityLabel={post.liked ? 'Beğeniyi geri al' : 'Beğen'}>
            <Ionicons name={post.liked ? 'heart' : 'heart-outline'} size={22} color={post.liked ? colors.accent : colors.text} />
            <Text variant="label">{post.like_count}</Text>
          </Pressable>
          <Pressable
            onPress={() => showComments && router.push(`/post/${post.id}`)}
            hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            accessibilityLabel="Yorumlar"
          >
            <Ionicons name="chatbubble-outline" size={20} color={colors.text} />
            <Text variant="label">{post.comment_count}</Text>
          </Pressable>
        </View>
      </View>
    </Card>
  );
}
