import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PostList } from '@/components/PostList';
import { Button, Text } from '@/components/ui';
import { useTheme } from '@/lib/theme';

export default function FeedScreen() {
  const { colors, spacing, radius, fonts } = useTheme();
  const [mode, setMode] = useState<'all' | 'following'>('all');

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.md }}>
        <Text variant="display">Akış</Text>
        <View style={{ flexDirection: 'row', backgroundColor: colors.cardAlt, borderRadius: radius.pill, padding: 4 }}>
          {(
            [
              ['all', 'Herkes'],
              ['following', 'Takip ettiklerim'],
            ] as const
          ).map(([k, label]) => (
            <Pressable
              key={k}
              onPress={() => setMode(k)}
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === k }}
              style={{ flex: 1, paddingVertical: 10, borderRadius: radius.pill, alignItems: 'center', backgroundColor: mode === k ? colors.card : 'transparent' }}
            >
              <Text style={{ fontFamily: fonts.semibold, color: mode === k ? colors.accent : colors.textMuted }}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <PostList
        query={{ mode }}
        empty={
          mode === 'following'
            ? {
                icon: 'people-outline',
                title: 'Henüz kimseyi takip etmiyorsun',
                text: 'Herkes sekmesinde beğendiğin kişilerin adına dokun ve takip et. Paylaşımları burada toplanır.',
                action: <Button title="Herkesi gör" variant="secondary" onPress={() => setMode('all')} />,
              }
            : {
                icon: 'images-outline',
                title: 'İlk paylaşımı sen yap',
                text: 'Bugünkü makyajını, rutinini ya da yeni keşfettiğin bir ürünü paylaş. Kullandığın ürünleri etiketle, başkaları fiyatlarını görsün.',
                action: <Button title="Paylaş" icon="add" onPress={() => router.push('/post/new')} />,
              }
        }
      />

      <Pressable
        onPress={() => router.push('/post/new')}
        accessibilityLabel="Yeni paylaşım"
        style={{
          position: 'absolute',
          right: spacing.lg,
          bottom: spacing.lg,
          width: 58,
          height: 58,
          borderRadius: 29,
          backgroundColor: colors.accent,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: '#000',
          shadowOpacity: 0.2,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 3 },
          elevation: 5,
        }}
      >
        <Ionicons name="add" size={30} color={colors.onAccent} />
      </Pressable>
    </SafeAreaView>
  );
}
