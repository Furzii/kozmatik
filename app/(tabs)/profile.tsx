import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Card, Chip, ChipRow, Screen, Text, type IconName } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { deleteMyAccount, fetchAllergens, updateProfile } from '@/lib/api';
import { HAIR_TYPES, SKIN_CONCERNS, SKIN_TONES, SKIN_TYPES, UNDERTONES, labelOf, labelsOf } from '@/lib/options';
import { fetchUserProfile, type UserProfileInfo } from '@/lib/social';
import { pastel, useTheme } from '@/lib/theme';
import type { Allergen } from '@/lib/types';

function Row({ icon, label, hint, onPress, danger, index = 0, last }: { icon: IconName; label: string; hint?: string; onPress: () => void; danger?: boolean; index?: number; last?: boolean }) {
  const { colors, isDark } = useTheme();
  const p = pastel(index, isDark);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: danger ? colors.warningBg : p.bg }}>
        <Ionicons name={icon} size={19} color={danger ? colors.warning : p.fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="label" color={danger ? colors.warning : colors.text}>
          {label}
        </Text>
        {hint ? (
          <Text variant="caption" muted numberOfLines={1}>
            {hint}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

function Stat({ value, label, onPress }: { value: number; label: string; onPress?: () => void }) {
  const { fonts } = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ flex: 1, alignItems: 'center', gap: 1 }}>
      <Text style={{ fontFamily: fonts.title, fontSize: 20, color: '#fff' }}>{value}</Text>
      <Text style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.85)' }}>{label}</Text>
    </Pressable>
  );
}

export default function ProfileScreen() {
  const { colors, spacing, fonts, radius } = useTheme();
  const { session, profile, allergenIds, signOut, refresh } = useAuth();
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [stats, setStats] = useState<UserProfileInfo | null>(null);
  const uid = session?.user.id;

  useFocusEffect(
    useCallback(() => {
      fetchAllergens().then(setAllergens).catch(() => undefined);
      if (uid) fetchUserProfile(uid).then(setStats).catch(() => undefined);
    }, [uid]),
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
      <LinearGradient
        colors={['#C9799A', '#6B2D4A']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: 28, padding: 20, gap: 16, overflow: 'hidden' }}
      >
        <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.08)', top: -80, right: -60 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {profile.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={{ width: 72, height: 72, borderRadius: 36, borderWidth: 3, borderColor: 'rgba(255,255,255,0.7)' }} />
          ) : (
            <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(255,255,255,0.22)', borderWidth: 3, borderColor: 'rgba(255,255,255,0.5)', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.title, fontSize: 32, color: '#fff' }}>{(profile.display_name || '?').charAt(0).toLocaleUpperCase('tr-TR')}</Text>
            </View>
          )}
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontFamily: fonts.title, fontSize: 24, lineHeight: 30, color: '#fff' }} numberOfLines={1}>
              {profile.display_name}
            </Text>
            {stats?.expert_title ? (
              <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                <Ionicons name="ribbon" size={12} color="#fff" />
                <Text style={{ color: '#fff', fontSize: 12, fontFamily: fonts.semibold }}>{stats.expert_title}</Text>
              </View>
            ) : session.user.email && !session.user.email.endsWith('privaterelay.appleid.com') ? (
              <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 13 }} numberOfLines={1}>
                {session.user.email}
              </Text>
            ) : null}
          </View>
          <Pressable onPress={() => router.push('/profile-edit')} hitSlop={8} accessibilityLabel="Profili düzenle" style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="create-outline" size={19} color="#fff" />
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: radius.lg, paddingVertical: 10 }}>
          <Stat value={stats?.posts ?? 0} label="Paylaşım" onPress={() => router.push(`/user/${profile.id}`)} />
          <Stat value={stats?.reviews ?? 0} label="Yorum" />
          <Stat value={stats?.followers ?? 0} label="Takipçi" onPress={() => router.push(`/user/${profile.id}`)} />
          <Stat value={stats?.following ?? 0} label="Takip" onPress={() => router.push(`/user/${profile.id}`)} />
        </View>
      </LinearGradient>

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

      <Card style={{ paddingVertical: 2 }}>
        <Row index={0} icon="color-palette-outline" label={profile.color_season ? 'Renk analizim' : 'Renk analizi yap'} hint="Sana yakışan tonları bul" onPress={() => router.push('/color')} />
        <Row index={1} icon="sparkles-outline" label="Bakım rutinim" hint="Sabah ve akşam adımların" onPress={() => router.push('/routine')} />
        <Row index={5} icon="alarm-outline" label="Bildirimler ve hatırlatıcılar" onPress={() => router.push('/reminders')} />
        <Row index={3} icon="images-outline" label="Paylaşımlarım ve takipçilerim" onPress={() => router.push(`/user/${profile.id}`)} last />
      </Card>

      <Card style={{ paddingVertical: 2 }}>
        <Row index={6} icon="shield-checkmark-outline" label="İzinlerim ve KVKK" onPress={() => router.push('/profile-edit')} />
        <Row index={4} icon="log-out-outline" label="Çıkış yap" onPress={signOut} />
        <Row icon="trash-outline" label="Hesabımı ve verilerimi sil" onPress={confirmDelete} danger last />
      </Card>

      <Text variant="caption" muted style={{ textAlign: 'center' }}>
        Kozmatik 0.1.0
      </Text>
    </Screen>
  );
}
