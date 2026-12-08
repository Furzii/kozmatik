import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { Card, Chip, ChipRow, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import {
  EVENING_TIMES,
  MORNING_TIMES,
  applyRoutineReminders,
  ensurePermission,
  loadPrefs,
  savePrefs,
  syncBagReminders,
  type ReminderPrefs,
} from '@/lib/reminders';
import { pushEnabled, setPushEnabled } from '@/lib/push';
import { useTheme } from '@/lib/theme';

function Switch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      style={{ width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: value ? colors.accent : colors.border, alignItems: value ? 'flex-end' : 'flex-start' }}
    >
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.card }} />
    </Pressable>
  );
}

export default function RemindersScreen() {
  const { colors, spacing } = useTheme();
  const { session } = useAuth();
  const [prefs, setPrefs] = useState<ReminderPrefs | null>(null);
  const [push, setPush] = useState(true);

  useEffect(() => {
    loadPrefs().then(setPrefs);
    pushEnabled().then(setPush);
  }, []);

  const togglePush = async (on: boolean) => {
    setPush(on);
    const ok = await setPushEnabled(on);
    if (on && !ok) {
      setPush(false);
      await setPushEnabled(false);
      Alert.alert('Bildirim izni kapalı', 'Anlık bildirimler için Ayarlar\'dan Kozmatik bildirimlerine izin ver.', [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Ayarları aç', onPress: () => Linking.openSettings() },
      ]);
    }
  };

  const update = async (next: ReminderPrefs) => {
    const turningOn = (next.morning && !prefs?.morning) || (next.evening && !prefs?.evening) || (next.bagExpiry && !prefs?.bagExpiry);
    if (turningOn || next.morning || next.evening || next.bagExpiry) {
      const ok = await ensurePermission();
      if (!ok) {
        Alert.alert('Bildirim izni kapalı', 'Hatırlatıcıları alabilmek için Ayarlar\'dan Kozmatik bildirimlerine izin ver.', [
          { text: 'Vazgeç', style: 'cancel' },
          { text: 'Ayarları aç', onPress: () => Linking.openSettings() },
        ]);
        return;
      }
    }
    setPrefs(next);
    await savePrefs(next);
    try {
      await applyRoutineReminders(next);
      if (session) await syncBagReminders(session.user.id);
    } catch (e) {
      Alert.alert('Hatırlatıcı kurulamadı', (e as Error).message);
    }
  };

  if (!prefs) return null;

  const slot = (key: 'morning' | 'evening', title: string, hint: string, times: string[], def: string) => (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="subtitle">{title}</Text>
          <Text variant="caption" muted>
            {hint}
          </Text>
        </View>
        <Switch value={!!prefs[key]} onChange={(v) => update({ ...prefs, [key]: v ? def : null })} />
      </View>
      {prefs[key] && (
        <ChipRow>
          {times.map((t) => (
            <Chip key={t} label={t} selected={prefs[key] === t} onPress={() => update({ ...prefs, [key]: t })} />
          ))}
        </ChipRow>
      )}
    </Card>
  );

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 }}>
      <Text muted>Hatırlatıcılar telefonunda zamanlanır, internet olmasa da çalışır.</Text>
      {slot('morning', 'Sabah rutini', 'Her sabah seçtiğin saatte hatırlatırız', MORNING_TIMES, '08:30')}
      {slot('evening', 'Akşam rutini', 'Her akşam seçtiğin saatte hatırlatırız', EVENING_TIMES, '21:30')}
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="subtitle">Ürün ömrü</Text>
          <Text variant="caption" muted>
            Çantam'daki bir ürünün kullanım süresi dolmadan 1 hafta önce ve dolduğu gün haber veririz.
          </Text>
        </View>
        <Switch value={prefs.bagExpiry} onChange={(v) => update({ ...prefs, bagExpiry: v })} />
      </Card>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="subtitle">Anlık bildirimler</Text>
          <Text variant="caption" muted>
            Beğeni, yorum, yeni takipçi, sorularına gelen cevaplar ve listendeki ürünlerin fiyat düşüşleri telefonuna bildirim olarak gelir.
          </Text>
        </View>
        <Switch value={push} onChange={togglePush} />
      </Card>
    </ScrollView>
  );
}
