import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '@/components/PostCard';
import { PostList } from '@/components/PostList';
import { Button, Card, EmptyState, Loading, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { badgesFor } from '@/lib/badges';
import { SKIN_TYPES, labelsOf } from '@/lib/options';
import { fetchUserProfile, setBlock, setFollow, type UserProfileInfo } from '@/lib/social';
import { useTheme } from '@/lib/theme';

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Text variant="title">{n}</Text>
      <Text variant="caption" muted>
        {label}
      </Text>
    </View>
  );
}

export default function UserScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { session } = useAuth();
  const me = session!.user.id;
  const [info, setInfo] = useState<UserProfileInfo | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetchUserProfile(id)
      .then(setInfo)
      .catch((e: Error) => {
        setInfo(null);
        Alert.alert('Profil yüklenemedi', e.message);
      });
  }, [id]);

  useEffect(load, [load]);

  if (info === undefined) return <Loading />;
  if (info === null || info.blocked_me) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <EmptyState icon="person-outline" title="Bu profil görüntülenemiyor" />
      </View>
    );
  }

  const toggleFollow = async () => {
    setBusy(true);
    try {
      await setFollow(me, info.id, !info.is_following);
      load();
    } catch (e) {
      Alert.alert('Güncellenemedi', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toggleBlock = () => {
    if (info.blocked_by_me) {
      setBlock(me, info.id, false).then(load).catch((e: Error) => Alert.alert('Kaldırılamadı', e.message));
      return;
    }
    Alert.alert(`${info.display_name} engellensin mi?`, 'Birbirinizin paylaşımlarını ve yorumlarını görmezsiniz, takip de kalkar. Engeli istediğin zaman kaldırabilirsin.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Engelle', style: 'destructive', onPress: () => setBlock(me, info.id, true).then(load).catch((e: Error) => Alert.alert('Engellenemedi', e.message)) },
    ]);
  };

  const skin = labelsOf(SKIN_TYPES, info.skin_types);
  const header = (
    <Card style={{ alignItems: 'center', gap: 12 }}>
      <Avatar name={info.display_name} size={72} />
      <View style={{ alignItems: 'center' }}>
        <Text variant="title">{info.display_name}</Text>
        {skin ? (
          <Text variant="caption" muted>
            {skin} cilt
          </Text>
        ) : null}
        {info.follows_me && !info.is_me ? (
          <Text variant="caption" color={colors.accent}>
            Seni takip ediyor
          </Text>
        ) : null}
      </View>
      {badgesFor(info).length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
          {badgesFor(info).map((b) => (
            <View
              key={b.key}
              accessibilityLabel={`${b.label}: ${b.hint}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: b.special ? colors.successBg : colors.primarySoft }}
            >
              <Ionicons name={b.icon} size={13} color={b.special ? colors.success : colors.accent} />
              <Text variant="caption" color={b.special ? colors.success : colors.accent}>
                {b.label}
              </Text>
            </View>
          ))}
        </View>
      )}
      <View style={{ flexDirection: 'row', alignSelf: 'stretch' }}>
        <Stat n={info.posts} label="Paylaşım" />
        <Stat n={info.followers} label="Takipçi" />
        <Stat n={info.following} label="Takip" />
        <Stat n={info.reviews} label="Ürün yorumu" />
      </View>
      {!info.is_me && (
        <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
          {!info.blocked_by_me && (
            <Button
              title={info.is_following ? 'Takip ediliyor' : 'Takip et'}
              icon={info.is_following ? 'checkmark' : 'person-add-outline'}
              variant={info.is_following ? 'secondary' : 'primary'}
              onPress={toggleFollow}
              loading={busy}
              style={{ flex: 1 }}
            />
          )}
          <Button title={info.blocked_by_me ? 'Engeli kaldır' : 'Engelle'} variant="ghost" onPress={toggleBlock} />
        </View>
      )}
    </Card>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: info.is_me ? 'Profilim' : info.display_name }} />
      {info.blocked_by_me ? (
        <View style={{ padding: 16 }}>
          {header}
          <Text muted style={{ textAlign: 'center', marginTop: 16 }}>
            Bu kişiyi engelledin. Paylaşımlarını görmek için engeli kaldır.
          </Text>
        </View>
      ) : (
        <PostList
          query={{ userId: info.id }}
          header={header}
          empty={{ icon: 'images-outline', title: info.is_me ? 'Henüz paylaşım yapmadın' : 'Henüz paylaşım yok' }}
        />
      )}
    </View>
  );
}
