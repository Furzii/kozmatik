import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { Button, Input, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { fetchProduct, searchProducts } from '@/lib/api';
import { createPost, type NewPhoto } from '@/lib/social';
import { useTheme } from '@/lib/theme';

const MAX_PHOTOS = 4;
const MAX_TAGS = 5;

type Tag = { id: string; name: string; brand: string };
type Photo = NewPhoto & { uri: string };

export default function NewPostScreen() {
  const { colors, spacing, radius } = useTheme();
  const { session } = useAuth();
  const params = useLocalSearchParams<{ productId?: string }>();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [body, setBody] = useState('');
  const [tags, setTags] = useState<Tag[]>([]);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Tag[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);

  // Ürün sayfasından "Bu ürünle paylaş" ile gelindiyse ürünü baştan etiketle
  useEffect(() => {
    if (!params.productId) return;
    fetchProduct(params.productId)
      .then((p) => setTags([{ id: p.id, name: p.name, brand: p.brand.name }]))
      .catch(() => undefined);
  }, [params.productId]);

  useEffect(() => {
    if (q.trim().length < 2) return setResults([]);
    const t = setTimeout(() => {
      setSearching(true);
      searchProducts({ query: q, limit: 8 })
        .then((r) => setResults(r.map((p) => ({ id: p.id, name: p.name, brand: p.brand_name }))))
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const pick = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('İzin gerekli', 'Fotoğraf eklemek için galeri izni vermelisin.');
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      base64: true,
      allowsMultipleSelection: true,
      selectionLimit: MAX_PHOTOS - photos.length,
    });
    if (res.canceled) return;
    const added = res.assets
      .filter((a) => a.base64)
      .map((a) => ({ uri: a.uri, base64: a.base64!, mimeType: a.mimeType ?? 'image/jpeg' }));
    setPhotos((prev) => [...prev, ...added].slice(0, MAX_PHOTOS));
  };

  const camera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return Alert.alert('İzin gerekli', 'Fotoğraf çekmek için kamera izni vermelisin.');
    const res = await ImagePicker.launchCameraAsync({ quality: 0.7, base64: true });
    if (!res.canceled && res.assets[0]?.base64) {
      const a = res.assets[0];
      setPhotos((prev) => [...prev, { uri: a.uri, base64: a.base64!, mimeType: a.mimeType ?? 'image/jpeg' }].slice(0, MAX_PHOTOS));
    }
  };

  const submit = async () => {
    if (!photos.length && !body.trim()) return Alert.alert('Boş paylaşım', 'Bir fotoğraf ekle ya da bir şeyler yaz.');
    setBusy(true);
    try {
      await createPost(session!.user.id, body, photos, tags.map((t) => t.id));
      router.back();
    } catch (e) {
      Alert.alert('Paylaşılamadı', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 8 }}>
          <Text variant="label">Fotoğraflar (en fazla {MAX_PHOTOS})</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {photos.map((p, i) => (
              <View key={p.uri}>
                <Image source={{ uri: p.uri }} style={{ width: 110, height: 110, borderRadius: radius.md }} />
                <Pressable
                  onPress={() => setPhotos(photos.filter((_, j) => j !== i))}
                  hitSlop={6}
                  style={{ position: 'absolute', top: -6, right: -6 }}
                  accessibilityLabel="Fotoğrafı kaldır"
                >
                  <Ionicons name="close-circle" size={24} color={colors.accent} />
                </Pressable>
              </View>
            ))}
            {photos.length < MAX_PHOTOS && (
              <>
                <Pressable
                  onPress={pick}
                  style={{ width: 110, height: 110, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary, alignItems: 'center', justifyContent: 'center', gap: 4 }}
                >
                  <Ionicons name="images-outline" size={26} color={colors.accent} />
                  <Text variant="caption" color={colors.accent}>
                    Galeri
                  </Text>
                </Pressable>
                <Pressable
                  onPress={camera}
                  style={{ width: 110, height: 110, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary, alignItems: 'center', justifyContent: 'center', gap: 4 }}
                >
                  <Ionicons name="camera-outline" size={26} color={colors.accent} />
                  <Text variant="caption" color={colors.accent}>
                    Çek
                  </Text>
                </Pressable>
              </>
            )}
          </ScrollView>
        </View>

        <Input
          label="Ne paylaşmak istersin?"
          value={body}
          onChangeText={setBody}
          placeholder="Bugünkü makyajım, rutinim, yeni favorim..."
          multiline
          maxLength={1000}
          style={{ minHeight: 110, textAlignVertical: 'top' }}
        />

        <View style={{ gap: 8 }}>
          <Text variant="label">Kullandığın ürünleri etiketle ({tags.length}/{MAX_TAGS})</Text>
          <Text variant="caption" muted style={{ marginTop: -4 }}>
            Etiketlediğin ürünlere dokunan kişi fiyatlarını ve yorumlarını görür.
          </Text>
          {tags.map((t) => (
            <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.md, backgroundColor: colors.primarySoft }}>
              <Ionicons name="pricetag" size={16} color={colors.accent} />
              <View style={{ flex: 1 }}>
                <Text variant="caption" muted>
                  {t.brand}
                </Text>
                <Text variant="label" numberOfLines={1}>
                  {t.name}
                </Text>
              </View>
              <Pressable onPress={() => setTags(tags.filter((x) => x.id !== t.id))} hitSlop={8} accessibilityLabel="Etiketi kaldır">
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </Pressable>
            </View>
          ))}
          {tags.length < MAX_TAGS && (
            <>
              <Input icon="search" value={q} onChangeText={setQ} placeholder="Ürün ara ve ekle" autoCorrect={false} />
              {searching && <ActivityIndicator color={colors.accent} />}
              {results
                .filter((r) => !tags.some((t) => t.id === r.id))
                .map((r) => (
                  <Pressable
                    key={r.id}
                    onPress={() => {
                      setTags([...tags, r].slice(0, MAX_TAGS));
                      setQ('');
                      setResults([]);
                    }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }}
                  >
                    <Ionicons name="add-circle-outline" size={20} color={colors.accent} />
                    <View style={{ flex: 1 }}>
                      <Text variant="caption" muted>
                        {r.brand}
                      </Text>
                      <Text variant="label" numberOfLines={1}>
                        {r.name}
                      </Text>
                    </View>
                  </Pressable>
                ))}
            </>
          )}
        </View>

        <Text variant="caption" muted>
          Paylaşımın tüm Kozmatik kullanıcılarına görünür. Hakaret, reklam ve başkasına ait fotoğraf içeren paylaşımlar kaldırılır.
        </Text>
        <Button title="Paylaş" icon="send" onPress={submit} loading={busy} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
