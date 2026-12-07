import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactElement } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { fetchFeed, type FeedQuery, type Post } from '@/lib/social';
import { useTheme } from '@/lib/theme';
import { PostCard } from './PostCard';
import { EmptyState, ErrorBox, type IconName } from './ui';

const PAGE = 15;

/** Sonsuz kaydırmalı paylaşım listesi (akış, kullanıcı profili, ürün paylaşımları) */
export function PostList({
  query,
  header,
  empty,
}: {
  query: Omit<FeedQuery, 'before' | 'limit'>;
  header?: ReactElement | null;
  empty: { icon: IconName; title: string; text?: string; action?: ReactElement };
}) {
  const { colors, spacing } = useTheme();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const req = useRef(0);
  const key = JSON.stringify(query);

  const load = useCallback(
    async (before?: string) => {
      const id = ++req.current;
      setLoading(true);
      setError(null);
      try {
        const res = await fetchFeed({ ...JSON.parse(key), before, limit: PAGE });
        if (id !== req.current) return;
        setPosts((prev) => (before ? [...prev, ...res.filter((p) => !prev.some((x) => x.id === p.id))] : res));
        setHasMore(res.length === PAGE);
      } catch (e) {
        if (id === req.current) setError((e as Error).message);
      } finally {
        if (id === req.current) setLoading(false);
      }
    },
    [key],
  );

  // Ekrana her dönüşte (ör. yeni paylaşım sonrası, yorum yazınca) tazele
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <FlatList
      data={posts}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => (
        <PostCard
          post={item}
          onChange={(p) => setPosts((prev) => prev.map((x) => (x.id === p.id ? p : x)))}
          onRemove={(authorId) =>
            setPosts((prev) => prev.filter((x) => x.id !== item.id && (!authorId || x.author.id !== authorId)))
          }
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: 96 }}
      ListHeaderComponent={
        <View style={{ gap: 12, marginBottom: 14 }}>
          {header}
          {error && <ErrorBox message={error} onRetry={() => load()} />}
        </View>
      }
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
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (!loading && hasMore && posts.length) load(posts[posts.length - 1].created_at);
      }}
      ListEmptyComponent={
        loading ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 32 }} />
        ) : error ? null : (
          <EmptyState icon={empty.icon} title={empty.title} text={empty.text}>
            {empty.action}
          </EmptyState>
        )
      }
      ListFooterComponent={loading && posts.length ? <ActivityIndicator color={colors.accent} style={{ marginTop: 16 }} /> : null}
    />
  );
}
