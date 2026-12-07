import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, PostCard } from '@/components/PostCard';
import { EmptyState, ErrorBox, Loading, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { timeAgo } from '@/lib/format';
import { REPORT_REASONS, addComment, deleteComment, fetchComments, fetchFeed, reportContent, type Post, type PostComment } from '@/lib/social';
import { useTheme } from '@/lib/theme';

export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, radius, fonts } = useTheme();
  const { session } = useAuth();
  const userId = session!.user.id;
  const [post, setPost] = useState<Post | null | undefined>(undefined);
  const [comments, setComments] = useState<PostComment[] | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [p, c] = await Promise.all([fetchFeed({ postId: id, limit: 1 }), fetchComments(id)]);
      setPost(p[0] ?? null);
      setComments(c);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const send = async () => {
    if (!text.trim()) return;
    setSending(true);
    try {
      await addComment(id, userId, text);
      setText('');
      await load();
    } catch (e) {
      Alert.alert('Gönderilemedi', (e as Error).message);
    } finally {
      setSending(false);
    }
  };

  const commentMenu = (c: PostComment) => {
    const opts: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [];
    if (c.can_delete)
      opts.push({
        text: 'Yorumu sil',
        style: 'destructive',
        onPress: () => deleteComment(c.id).then(load).catch((e: Error) => Alert.alert('Silinemedi', e.message)),
      });
    if (!c.is_mine)
      opts.push({
        text: 'Şikâyet et',
        onPress: () =>
          Alert.alert('Neden şikâyet ediyorsun?', undefined, [
            ...REPORT_REASONS.map((r) => ({
              text: r,
              onPress: () =>
                reportContent({ commentId: c.id }, userId, r)
                  .then(() => Alert.alert('Teşekkürler', 'Şikâyetin ekibimize iletildi.'))
                  .catch((e: Error) => Alert.alert('Gönderilemedi', e.message)),
            })),
            { text: 'Vazgeç', style: 'cancel' as const },
          ]),
      });
    opts.push({ text: 'Vazgeç', style: 'cancel' });
    Alert.alert(c.author.display_name, undefined, opts);
  };

  if (error) return <View style={{ padding: spacing.lg }}><ErrorBox message={error} onRetry={load} /></View>;
  if (post === undefined) return <Loading />;
  if (post === null)
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <EmptyState icon="eye-off-outline" title="Paylaşım bulunamadı" text="Silinmiş ya da artık görüntülenemiyor olabilir." />
      </View>
    );

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <FlatList
          data={comments ?? []}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: spacing.lg, gap: 14, paddingBottom: 24 }}
          ListHeaderComponent={
            <View style={{ gap: 16 }}>
              <PostCard post={post} onChange={setPost} onRemove={() => router.back()} showComments={false} />
              <Text variant="subtitle">Yorumlar ({post.comment_count})</Text>
            </View>
          }
          renderItem={({ item: c }) => (
            <Pressable onLongPress={() => commentMenu(c)} style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={() => router.push(`/user/${c.author.id}`)}>
                <Avatar name={c.author.display_name} size={32} />
              </Pressable>
              <View style={{ flex: 1, backgroundColor: colors.card, borderRadius: radius.md, padding: 10, borderWidth: 1, borderColor: colors.border }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text variant="label" style={{ flex: 1 }}>
                    {c.author.display_name}
                    <Text variant="caption" muted>
                      {'  '}
                      {timeAgo(c.created_at)}
                    </Text>
                  </Text>
                  <Pressable onPress={() => commentMenu(c)} hitSlop={8} accessibilityLabel="Yorum seçenekleri">
                    <Ionicons name="ellipsis-horizontal" size={16} color={colors.textMuted} />
                  </Pressable>
                </View>
                <Text>{c.body}</Text>
              </View>
            </Pressable>
          )}
          ListEmptyComponent={
            comments === null ? <ActivityIndicator color={colors.accent} /> : <Text muted>İlk yorumu sen yaz.</Text>
          }
        />
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: 10,
            padding: 12,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            backgroundColor: colors.card,
          }}
        >
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Yorum yaz..."
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={500}
            style={{
              flex: 1,
              maxHeight: 110,
              backgroundColor: colors.background,
              borderRadius: 18,
              paddingHorizontal: 14,
              paddingVertical: 9,
              color: colors.text,
              fontFamily: fonts.regular,
              fontSize: 15,
            }}
          />
          <Pressable
            onPress={send}
            disabled={sending || !text.trim()}
            style={{ backgroundColor: colors.accent, borderRadius: 20, width: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: text.trim() ? 1 : 0.4 }}
            accessibilityLabel="Gönder"
          >
            {sending ? <ActivityIndicator color={colors.onAccent} /> : <Ionicons name="send" size={18} color={colors.onAccent} />}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
