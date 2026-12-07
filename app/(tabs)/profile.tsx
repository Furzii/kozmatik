import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Card, Chip, ChipRow, Screen, Text, type IconName } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { deleteMyAccount, fetchAllergens, updateProfile } from '@/lib/api';
import { HAIR_TYPES, SKIN_CONCERNS, SKIN_TONES, SKIN_TYPES, UNDERTONES, labelOf, labelsOf } from '@/lib/options';
import { useTheme } from '@/lib/theme';
import type { Allergen } from '@/lib/types';

function Row({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) {
  const { colors } = useTheme();
  const color = danger ? colors.warning : colors.text;
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 }}>
      <Ionicons name={icon} size={20} color={danger ? colors.warning : colors.accent} />
      <Text variant="label" color={color} style={{ flex: 1 }}>
        {label}
      </Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

export default function ProfileScreen() {
  const { colors, spacing } = useTheme();
  const { session, profile, allergenIds, signOut, refresh } = useAuth();
  const [allergens, setAllergens] = useState<Allergen[]>([]);

  useFocusEffect(
    useCallback(() => {
      fetchAllergens().then(setAllergens).catch(() => undefined);
    }, []),
  );

  if (!profile || !session) return null;

  const myAllergens = allergens.filter((a) => allergenIds.includes(a.id));
  const facts = [
    labelsOf(SKIN_TYPES, profile.skin_types) && `${labelsOf(SKIN_TYPES, profile.skin_types)} cilt`,
    labelOf(SKIN_TONES, profile.skin_tone) && `${labelOf(SKIN_TONES, profile.skin_tone)} ton`,
    labelOf(UNDERTONES, profile.undertone) && `${labelOf(UNDERTONES, profile.undertone)} alt ton`,
    labelOf(HAIR_TYPES, profile.hair_type) && `${labelOf(HAIR_TYPES, profile.hair_type)} saç`,
  ].filter(Boolean) as string[];
  const concerns = profile.skin_concerns.map((c) => labelOf(SKIN_CONCERNS, c)).filter(Boolean);
  const prefs = [
    profile.prefers_vegan && 'Vegan',
    profile.prefers_cruelty_free && 'Cruelty-free',
    profile.prefers_halal && 'Helal',
    profile.prefers_organic && 'Organik',
    profile.is_pregnant && 'Hamilelik / emzirme',
  ].filter(Boolean) as string[];

  const toggleHide = async () => {
    try {
      await updateProfile(profile.id, { hide_unsuitable: !profile.hide_unsuitable });
      await refresh();
    } catch (e) {
      Alert.alert('Kaydedilemedi', (e as Error).message);
    }
  };

  const confirmDelete = () =>
    Alert.alert(
      'Hesabını silmek istediğine emin misin?',
      'Profilin, alerjen bilgilerin, listelerin ve yorumların kalıcı olarak silinir. Bu işlem geri alınamaz.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Hesabımı sil',
          style: 'destructive',
          onPress: () => deleteMyAccount().catch((e: Error) => Alert.alert('Silinemedi', e.message)),
        },
      ],
    );

  return (
    <Screen contentStyle={{ gap: spacing.lg }}>
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: spacing.md }}>
        <View
          style={{
            width: 76,
            height: 76,
            borderRadius: 38,
            backgroundColor: colors.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text variant="display" color={colors.accent}>
            {(profile.display_name || '?').charAt(0).toLocaleUpperCase('tr-TR')}
          </Text>
        </View>
        <Text variant="title">{profile.display_name}</Text>
        <Text variant="caption" muted>
          {session.user.email}
        </Text>
      </View>

      <Card style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text variant="subtitle">Cilt profilim</Text>
          <Pressable onPress={() => router.push('/profile-edit')} hitSlop={8}>
            <Text variant="label" color={colors.accent}>
              Düzenle
            </Text>
          </Pressable>
        </View>
        {facts.length > 0 ? <Text>{facts.join(' · ')}</Text> : <Text muted>Henüz doldurulmadı.</Text>}
        {concerns.length > 0 && (
          <ChipRow>
            {concerns.map((c) => (
              <Chip key={c} label={c} />
            ))}
          </ChipRow>
        )}
        <View style={{ gap: 8 }}>
          <Text variant="label">Alerjen ve hassasiyetlerim</Text>
          {myAllergens.length > 0 ? (
            <ChipRow>
              {myAllergens.map((a) => (
                <Chip key={a.id} label={a.name} tone="warning" icon="alert-circle-outline" />
              ))}
            </ChipRow>
          ) : (
            <Text variant="caption" muted>
              Alerjen eklemedin. Eklersen ürünlerde sana özel uyarı gösteririz.
            </Text>
          )}
        </View>
        {prefs.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text variant="label">Tercihlerim</Text>
            <ChipRow>
              {prefs.map((p) => (
                <Chip key={p} label={p} tone="success" />
              ))}
            </ChipRow>
          </View>
        )}
        {myAllergens.length > 0 && (
          <Pressable onPress={toggleHide} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name={profile.hide_unsuitable ? 'checkbox' : 'square-outline'} size={22} color={colors.accent} />
            <Text variant="label" style={{ flex: 1 }}>
              Bana uygun olmayan ürünleri gizle
            </Text>
          </Pressable>
        )}
      </Card>

      <Card style={{ paddingVertical: 4 }}>
        <Row icon="color-palette-outline" label={profile.color_season ? 'Renk analizim' : 'Renk analizi yap'} onPress={() => router.push('/color')} />
        <Row icon="sparkles-outline" label="Bakım rutinim" onPress={() => router.push('/routine')} />
        <Row icon="alarm-outline" label="Hatırlatıcılar" onPress={() => router.push('/reminders')} />
        <Row icon="images-outline" label="Paylaşımlarım ve takipçilerim" onPress={() => router.push(`/user/${profile.id}`)} />
        <Row icon="shield-checkmark-outline" label="İzinlerim ve KVKK" onPress={() => router.push('/profile-edit')} />
        <Row icon="log-out-outline" label="Çıkış yap" onPress={signOut} />
        <Row icon="trash-outline" label="Hesabımı ve verilerimi sil" onPress={confirmDelete} danger />
      </Card>

      <Text variant="caption" muted style={{ textAlign: 'center' }}>
        Kozmatik 0.1.0
      </Text>
    </Screen>
  );
}
