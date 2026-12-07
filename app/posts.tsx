import { Stack, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { PostList } from '@/components/PostList';
import { Button } from '@/components/ui';
import { useTheme } from '@/lib/theme';

/** Bir ürünün etiketlendiği paylaşımlar */
export default function ProductPostsScreen() {
  const { productId, name } = useLocalSearchParams<{ productId: string; name?: string }>();
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: name ? `${name} paylaşımları` : 'Paylaşımlar' }} />
      <PostList
        query={{ productId }}
        empty={{
          icon: 'images-outline',
          title: 'Bu ürünle henüz paylaşım yok',
          text: 'Kullanıyorsan bir fotoğrafla paylaş, ürünü etiketle.',
          action: <Button title="Bu ürünle paylaş" icon="add" onPress={() => router.push({ pathname: '/post/new', params: { productId } })} />,
        }}
      />
    </View>
  );
}
