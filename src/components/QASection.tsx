import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, TextInput, View } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { timeAgo } from '@/lib/format';
import { askQuestion, answerQuestion, deleteAnswer, deleteQuestion, fetchQA, reportQA, type Answer, type Question } from '@/lib/qa';
import { REPORT_REASONS } from '@/lib/social';
import { useTheme } from '@/lib/theme';
import { Button, Card, SectionHeader, Text } from './ui';

export function ExpertBadge({ title }: { title: string | null | undefined }) {
  const { colors } = useTheme();
  if (!title) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.successBg, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 }}>
      <Ionicons name="shield-checkmark" size={11} color={colors.success} />
      <Text variant="caption" color={colors.success} style={{ fontSize: 11 }}>
        {title}
      </Text>
    </View>
  );
}

function Composer({ placeholder, onSend, min }: { placeholder: string; onSend: (t: string) => Promise<void>; min: number }) {
  const { colors, fonts, radius } = useTheme();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        multiline
        maxLength={500}
        style={{ flex: 1, minHeight: 42, maxHeight: 110, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, color: colors.text, fontFamily: fonts.regular, fontSize: 14 }}
      />
      <Pressable
        disabled={busy || text.trim().length < min}
        onPress={async () => {
          setBusy(true);
          try {
            await onSend(text);
            setText('');
          } catch (e) {
            Alert.alert('Gönderilemedi', (e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
        style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', opacity: text.trim().length >= min ? 1 : 0.4 }}
        accessibilityLabel="Gönder"
      >
        {busy ? <ActivityIndicator color={colors.onAccent} /> : <Ionicons name="send" size={17} color={colors.onAccent} />}
      </Pressable>
    </View>
  );
}

/** Ürün sayfası: "Bu fondöten kuru ciltte pul pul yapar mı?" gibi sorular ve cevapları */
export function QASection({ productId }: { productId: string }) {
  const { colors, radius } = useTheme();
  const { session } = useAuth();
  const userId = session!.user.id;
  const [qs, setQs] = useState<Question[] | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [answering, setAnswering] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchQA(productId).then(setQs).catch(() => setQs([]));
  }, [productId]);
  useEffect(load, [load]);

  const menu = (kind: 'question' | 'answer', item: Question | Answer) => {
    const opts: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [];
    if (item.is_mine)
      opts.push({
        text: 'Sil',
        style: 'destructive',
        onPress: () => (kind === 'question' ? deleteQuestion(item.id) : deleteAnswer(item.id)).then(load).catch((e: Error) => Alert.alert('Silinemedi', e.message)),
      });
    else
      opts.push({
        text: 'Şikâyet et',
        onPress: () =>
          Alert.alert('Neden şikâyet ediyorsun?', undefined, [
            ...REPORT_REASONS.map((r) => ({
              text: r,
              onPress: () =>
                reportQA(kind === 'question' ? { questionId: item.id } : { answerId: item.id }, userId, r)
                  .then(() => Alert.alert('Teşekkürler', 'Şikâyetin ekibimize iletildi.'))
                  .catch((e: Error) => Alert.alert('Gönderilemedi', e.message)),
            })),
            { text: 'Vazgeç', style: 'cancel' as const },
          ]),
      });
    opts.push({ text: 'Vazgeç', style: 'cancel' });
    Alert.alert(item.author.display_name, undefined, opts);
  };

  const visible = qs ? (showAll ? qs : qs.slice(0, 3)) : [];

  return (
    <View style={{ gap: 12 }}>
      <SectionHeader title={`Soru-cevap${qs?.length ? ` (${qs.length})` : ''}`} />
      <Composer placeholder="Bu ürünle ilgili bir soru sor..." min={5} onSend={async (t) => { await askQuestion(productId, userId, t); load(); }} />
      {qs === null ? (
        <ActivityIndicator color={colors.accent} />
      ) : qs.length === 0 ? (
        <Text muted>Henüz soru sorulmadı. Merak ettiğini sor, kullananlar cevaplasın.</Text>
      ) : (
        visible.map((q) => (
          <Card key={q.id} style={{ gap: 10 }}>
            <Pressable onLongPress={() => menu('question', q)} style={{ flexDirection: 'row', gap: 8 }}>
              <Text variant="subtitle" color={colors.accent}>
                S:
              </Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="label">{q.body}</Text>
                <Text variant="caption" muted>
                  {q.author.display_name} · {timeAgo(q.created_at)}
                </Text>
              </View>
              <Pressable onPress={() => menu('question', q)} hitSlop={8}>
                <Ionicons name="ellipsis-horizontal" size={16} color={colors.textMuted} />
              </Pressable>
            </Pressable>
            {q.answers.map((a) => (
              <Pressable key={a.id} onLongPress={() => menu('answer', a)} style={{ flexDirection: 'row', gap: 8, paddingLeft: 4 }}>
                <Text variant="subtitle" color={colors.success}>
                  C:
                </Text>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text>{a.body}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Pressable onPress={() => router.push(`/user/${a.author.id}`)}>
                      <Text variant="caption" muted>
                        {a.author.display_name}
                      </Text>
                    </Pressable>
                    <ExpertBadge title={a.author.expert_title} />
                    <Text variant="caption" muted>
                      · {timeAgo(a.created_at)}
                    </Text>
                  </View>
                </View>
                <Pressable onPress={() => menu('answer', a)} hitSlop={8}>
                  <Ionicons name="ellipsis-horizontal" size={16} color={colors.textMuted} />
                </Pressable>
              </Pressable>
            ))}
            {answering === q.id ? (
              <Composer placeholder="Cevabını yaz..." min={2} onSend={async (t) => { await answerQuestion(q.id, userId, t); setAnswering(null); load(); }} />
            ) : (
              <Pressable onPress={() => setAnswering(q.id)} style={{ alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.cardAlt }}>
                <Text variant="caption" color={colors.accent}>
                  {q.answers.length ? 'Sen de cevapla' : 'İlk cevabı sen ver'}
                </Text>
              </Pressable>
            )}
          </Card>
        ))
      )}
      {qs && qs.length > 3 && <Button title={showAll ? 'Daha az göster' : `Tüm soruları gör (${qs.length})`} variant="ghost" onPress={() => setShowAll(!showAll)} />}
    </View>
  );
}
