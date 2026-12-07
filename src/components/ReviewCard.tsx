import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { timeAgo } from '@/lib/format';
import { SKIN_TYPES, labelsOf } from '@/lib/options';
import { useTheme } from '@/lib/theme';
import type { Review } from '@/lib/types';
import { ExpertBadge } from './QASection';
import { Stars } from './Stars';
import { Card, Text } from './ui';

export function ReviewCard({
  review,
  isMine,
  myVote,
  onVote,
  onReport,
}: {
  review: Review;
  isMine: boolean;
  myVote: boolean | undefined;
  onVote: (helpful: boolean | null) => void;
  onReport: (reason: string) => void;
}) {
  const { colors } = useTheme();
  const name = review.author?.display_name || 'Kozmatik kullanıcısı';
  const skin = labelsOf(SKIN_TYPES, review.reviewer_skin_types);

  const askReport = () =>
    Alert.alert('Yorumu şikâyet et', 'Bu yorumda ne sorun var?', [
      { text: 'Sahte veya reklam', onPress: () => onReport('Sahte veya reklam') },
      { text: 'Hakaret veya taciz', onPress: () => onReport('Hakaret veya taciz') },
      { text: 'Ürünle ilgisiz', onPress: () => onReport('Ürünle ilgisiz') },
      { text: 'Vazgeç', style: 'cancel' },
    ]);

  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: colors.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text variant="label" color={colors.accent}>
            {name.charAt(0).toLocaleUpperCase('tr-TR')}
          </Text>
        </View>
        <Pressable style={{ flex: 1 }} onPress={() => router.push(`/user/${review.user_id}`)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text variant="label">
              {name}
              {isMine ? ' (sen)' : ''}
            </Text>
            <ExpertBadge title={review.author?.expert_title} />
          </View>
          <Text variant="caption" muted>
            {skin ? `${skin} cilt · ` : ''}
            {timeAgo(review.created_at)}
          </Text>
        </Pressable>
        <Stars value={review.rating} size={13} />
      </View>

      {review.title ? <Text variant="subtitle">{review.title}</Text> : null}
      <Text>{review.body}</Text>

      {review.photo_urls.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {review.photo_urls.map((uri) => (
            <Image key={uri} source={{ uri }} style={{ width: 90, height: 90, borderRadius: 10 }} contentFit="cover" />
          ))}
        </ScrollView>
      )}

      {!isMine && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <Text variant="caption" muted style={{ flex: 1 }}>
            {review.helpful_count > 0 ? `${review.helpful_count} kişi faydalı buldu` : 'Faydalı buldun mu?'}
          </Text>
          <Pressable
            hitSlop={8}
            onPress={() => onVote(myVote === true ? null : true)}
            accessibilityLabel="Faydalı"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
          >
            <Ionicons name={myVote === true ? 'thumbs-up' : 'thumbs-up-outline'} size={17} color={colors.accent} />
            <Text variant="caption" color={colors.accent}>
              Evet
            </Text>
          </Pressable>
          <Pressable
            hitSlop={8}
            onPress={() => onVote(myVote === false ? null : false)}
            accessibilityLabel="Faydalı değil"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
          >
            <Ionicons name={myVote === false ? 'thumbs-down' : 'thumbs-down-outline'} size={17} color={colors.textMuted} />
            <Text variant="caption" muted>
              Hayır
            </Text>
          </Pressable>
          <Pressable hitSlop={8} onPress={askReport} accessibilityLabel="Şikâyet et">
            <Ionicons name="flag-outline" size={16} color={colors.textMuted} />
          </Pressable>
        </View>
      )}
    </Card>
  );
}
