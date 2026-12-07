import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { Button, Card, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { updateProfile } from '@/lib/api';
import { SEASONS, seasonFromQuiz, type QuizAnswer, type Season } from '@/lib/colorSeason';
import { useTheme } from '@/lib/theme';

type Q = { key: keyof QuizAnswer; title: string; hint?: string; options: { value: string; label: string }[] };

const QUESTIONS: Q[] = [
  { key: 'veins', title: 'Gün ışığında bileğinin iç kısmındaki damarlar ne renk görünüyor?', options: [
    { value: 'warm', label: 'Yeşilimsi' }, { value: 'cool', label: 'Mavi ya da mor' }, { value: 'neutral', label: 'İkisi arası / emin değilim' }] },
  { key: 'jewelry', title: 'Hangi takı tenine daha çok yakışıyor?', options: [
    { value: 'warm', label: 'Altın' }, { value: 'cool', label: 'Gümüş' }, { value: 'neutral', label: 'İkisi de' }] },
  { key: 'sun', title: 'Güneşte cildin nasıl tepki veriyor?', options: [
    { value: 'tan', label: 'Kolayca bronzlaşırım' }, { value: 'burn', label: 'Önce kızarırım' }, { value: 'both', label: 'Biraz kızarıp sonra bronzlaşırım' }] },
  { key: 'depth', title: 'Ten rengin nasıl?', options: [
    { value: 'light', label: 'Açık' }, { value: 'medium', label: 'Orta / buğday' }, { value: 'deep', label: 'Esmer / koyu' }] },
  { key: 'contrast', title: 'Saç ve göz rengin ile ten rengin arasındaki fark?', hint: 'Örneğin koyu saç ve açık ten yüksek kontrasttır.', options: [
    { value: 'high', label: 'Belirgin (yüksek kontrast)' }, { value: 'medium', label: 'Orta' }, { value: 'low', label: 'Az (yumuşak, birbirine yakın)' }] },
];

function Palette({ season }: { season: Season }) {
  const { colors } = useTheme();
  const s = SEASONS[season];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {s.palette.map((p) => (
        <View key={p.hex} style={{ alignItems: 'center', width: 70, gap: 4 }}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: p.hex, borderWidth: 1, borderColor: colors.border }} />
          <Text variant="caption" style={{ textAlign: 'center' }}>
            {p.name}
          </Text>
        </View>
      ))}
    </View>
  );
}

export default function ColorScreen() {
  const { colors, spacing, radius } = useTheme();
  const { profile, refresh } = useAuth();
  const [answers, setAnswers] = useState<Partial<QuizAnswer>>({});
  const [step, setStep] = useState(0);
  const [retake, setRetake] = useState(false);
  const [saving, setSaving] = useState(false);
  const saved = profile?.color_season ?? null;

  if (saved && !retake) {
    const s = SEASONS[saved];
    return (
      <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 }}>
        <Card style={{ gap: 10, alignItems: 'center' }}>
          <Text variant="caption" muted>
            Senin mevsimin
          </Text>
          <Text variant="display" color={colors.accent}>
            {s.name}
          </Text>
          <Text style={{ textAlign: 'center' }}>{s.text}</Text>
        </Card>
        <Text variant="subtitle">Sana yakışan renkler</Text>
        <Palette season={saved} />
        <Card style={{ gap: 6 }}>
          <Text variant="label">Ruj önerisi</Text>
          <Text muted>{s.lips}. Ürün sayfalarındaki renklerde sana yakışanları "Yakışır" etiketiyle işaretliyoruz.</Text>
        </Card>
        <Card style={{ gap: 6 }}>
          <Text variant="label">Dikkat et</Text>
          <Text muted>{s.avoid}</Text>
        </Card>
        <Button title="Ruj ara" icon="search" onPress={() => router.push({ pathname: '/(tabs)/search', params: { sort: 'rating' } })} />
        <Button title="Testi yeniden yap" variant="ghost" onPress={() => { setRetake(true); setStep(0); setAnswers({}); }} />
        <Text variant="caption" muted style={{ textAlign: 'center' }}>
          Bu test bir ön fikir verir; ışık ve makyaj sonucu etkileyebilir. En doğru sonuç için gün ışığında, makyajsız yap.
        </Text>
      </ScrollView>
    );
  }

  const q = QUESTIONS[step];
  const choose = async (value: string) => {
    const next = { ...answers, [q.key]: value } as Partial<QuizAnswer>;
    setAnswers(next);
    if (step < QUESTIONS.length - 1) return setStep(step + 1);
    const season = seasonFromQuiz(next as QuizAnswer);
    setSaving(true);
    try {
      if (profile) await updateProfile(profile.id, { color_season: season });
      await refresh();
      setRetake(false);
    } catch (e) {
      Alert.alert('Kaydedilemedi', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {QUESTIONS.map((x, i) => (
          <View key={x.key} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? colors.accent : colors.border }} />
        ))}
      </View>
      <Text variant="caption" muted>
        Soru {step + 1} / {QUESTIONS.length} · Gün ışığında, makyajsız cevaplarsan sonuç daha doğru olur.
      </Text>
      <Text variant="title">{q.title}</Text>
      {q.hint && <Text muted>{q.hint}</Text>}
      <View style={{ gap: 10 }}>
        {q.options.map((o) => (
          <Pressable
            key={o.value}
            disabled={saving}
            onPress={() => choose(o.value)}
            style={{ padding: 16, borderRadius: radius.md, backgroundColor: answers[q.key] === o.value ? colors.primarySoft : colors.card, borderWidth: 1, borderColor: answers[q.key] === o.value ? colors.accent : colors.border }}
          >
            <Text variant="subtitle">{o.label}</Text>
          </Pressable>
        ))}
      </View>
      {step > 0 && <Button title="Geri" variant="ghost" onPress={() => setStep(step - 1)} />}
    </ScrollView>
  );
}
