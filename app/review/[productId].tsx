import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { StarInput } from '@/components/Stars';
import { Button, Input, Loading, Screen, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { deleteReview, fetchMyReview, fetchProduct, saveReview, uploadReviewPhoto } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import type { Review } from '@/lib/types';

const MAX_PHOTOS = 3;
const RATING_WORDS = ['', 'Hiç beğenmedim', 'Beğenmedim', 'Fena değil', 'Beğendim', 'Bayıldım'];

type Photo = { uri: string; base64?: string | null; mimeType?: string; uploaded?: string };

export default function WriteReviewScreen() {
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const { colors, spacing, radius } = useTheme();
  const { session } = useAuth();
  const userId = session!.user.id;

  const [productName, setProductName] = useState('');
  const [existing, setExisting] = useState<Review | null>(null);
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([fetchProduct(productId), fetchMyReview(productId, userId)])
      .then(([p, r]) => {
        setProductName(`${p.brand.name} ${p.name}`);
        if (r) {
          setExisting(r);
          setRating(r.rating);
          setTitle(r.title);
          setBody(r.body);
          setPhotos(r.photo_urls.map((u) => ({ uri: u, uploaded: u })));
        }
      })
      .catch((e: Error) => Alert.alert('Yüklenemedi', e.message))
      .finally(() => setReady(true));
  }, [productId, userId]);

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('İzin gerekli', 'Fotoğraf eklemek için galeri izni vermelisin.');
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      base64: true,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (!res.canceled && res.assets[0]) {
      const a = res.assets[0];
      setPhotos((prev) => [...prev, { uri: a.uri, base64: a.base64, mimeType: a.mimeType ?? 'image/jpeg' }].slice(0, MAX_PHOTOS));
    }
  };

  const submit = async () => {
    if (!rating) return Alert.alert('Puan ver', 'Lütfen 1 ile 5 arasında bir puan seç.');
    if (body.trim().length < 10) return Alert.alert('Biraz daha anlat', 'Yorumun en az 10 karakter olmalı.');
    setSaving(true);
    try {
      const urls: string[] = [];
      for (const p of photos) {
        if (p.uploaded) urls.push(p.uploaded);
        else if (p.base64) urls.push(await uploadReviewPhoto(userId, p.base64, p.mimeType));
      }
      await saveReview(productId, userId, { rating, title: title.trim(), body: body.trim(), photo_urls: urls }, existing?.id);
      router.back();
    } catch (e) {
      Alert.alert('Kaydedilemedi', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = () =>
    Alert.alert('Yorumu sil', 'Yorumun kalıcı olarak silinecek.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteReview(existing!.id);
            router.back();
          } catch (e) {
            Alert.alert('Silinemedi', (e as Error).message);
          }
        },
      },
    ]);

  if (!ready) return <Loading />;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen edges={['bottom']} contentStyle={{ gap: spacing.lg }}>
        <Text muted>{productName}</Text>

        <View style={{ alignItems: 'center', gap: 8 }}>
          <StarInput value={rating} onChange={setRating} />
          <Text variant="label" muted>
            {RATING_WORDS[rating] || 'Puanını seç'}
          </Text>
        </View>

        <Input label="Başlık" value={title} onChangeText={setTitle} placeholder="Örn. Gün boyu kalıcı" maxLength={120} />
        <Input
          label="Yorumun"
          value={body}
          onChangeText={setBody}
          placeholder="Neyi sevdin, neyi sevmedin? Cildinde nasıl durdu?"
          multiline
          maxLength={3000}
          style={{ minHeight: 140, textAlignVertical: 'top' }}
        />

        <View style={{ gap: 8 }}>
          <Text variant="label">Fotoğraflar (en fazla {MAX_PHOTOS})</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {photos.map((p, i) => (
              <View key={p.uri}>
                <Image source={{ uri: p.uri }} style={{ width: 84, height: 84, borderRadius: radius.md }} />
                <Pressable
                  onPress={() => setPhotos(photos.filter((_, j) => j !== i))}
                  hitSlop={6}
                  style={{ position: 'absolute', top: -6, right: -6 }}
                  accessibilityLabel="Fotoğrafı kaldır"
                >
                  <Ionicons name="close-circle" size={22} color={colors.accent} />
                </Pressable>
              </View>
            ))}
            {photos.length < MAX_PHOTOS && (
              <Pressable
                onPress={pickPhoto}
                style={{
                  width: 84,
                  height: 84,
                  borderRadius: radius.md,
                  borderWidth: 1.5,
                  borderStyle: 'dashed',
                  borderColor: colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="camera-outline" size={26} color={colors.accent} />
              </Pressable>
            )}
          </View>
        </View>

        <Text variant="caption" muted>
          Yorumunda cilt tipin de görünür, böylece senin gibi cildi olanlar yorumunu daha kolay bulur. Hakaret, reklam ve
          kişisel bilgi içeren yorumlar kaldırılır.
        </Text>

        <Button title={existing ? 'Güncelle' : 'Yorumu paylaş'} onPress={submit} loading={saving} />
        {existing && <Button title="Yorumumu sil" variant="ghost" onPress={remove} />}
      </Screen>
    </KeyboardAvoidingView>
  );
}
