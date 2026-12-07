import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { Sheet } from '@/components/ListModals';
import { ProductImage } from '@/components/ProductCard';
import { Button, Card, EmptyState, ErrorBox, Input, Loading, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { searchProducts } from '@/lib/api';
import {
  addRoutineStep,
  fetchRoutine,
  localDay,
  removeRoutineStep,
  routineTips,
  saveOrder,
  setChecked,
  streak,
  suggestedOrder,
  type RoutineData,
  type RoutineStep,
  type Slot,
} from '@/lib/routine';
import { useTheme } from '@/lib/theme';
import type { ProductSummary } from '@/lib/types';

const SLOTS: { key: Slot; label: string; icon: 'sunny-outline' | 'moon-outline' }[] = [
  { key: 'morning', label: 'Sabah', icon: 'sunny-outline' },
  { key: 'evening', label: 'Akşam', icon: 'moon-outline' },
];

function AddStepSheet({ visible, slot, existing, onClose, onAdd }: { visible: boolean; slot: Slot; existing: string[]; onClose: () => void; onAdd: (productId: string) => Promise<void> }) {
  const { colors, radius } = useTheme();
  const { bagIds } = useAuth();
  const [bag, setBag] = useState<ProductSummary[] | null>(null);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<ProductSummary[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const loadBag = () => {
    setQ('');
    setResults([]);
    const ids = [...bagIds];
    if (!ids.length) return setBag([]);
    searchProducts({ ids, limit: 50 }).then(setBag).catch(() => setBag([]));
  };

  useEffect(() => {
    if (q.trim().length < 2) return setResults([]);
    const t = setTimeout(() => searchProducts({ query: q, limit: 8 }).then(setResults).catch(() => setResults([])), 300);
    return () => clearTimeout(t);
  }, [q]);

  const row = (p: ProductSummary) => {
    const added = existing.includes(p.id);
    return (
      <Pressable
        key={p.id}
        disabled={added || busy !== null}
        onPress={async () => {
          setBusy(p.id);
          try {
            await onAdd(p.id);
          } finally {
            setBusy(null);
          }
        }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: radius.md, backgroundColor: colors.cardAlt, opacity: added ? 0.5 : 1 }}
      >
        <ProductImage uri={p.image_url} name={p.name} size={40} />
        <View style={{ flex: 1 }}>
          <Text variant="caption" muted numberOfLines={1}>
            {p.brand_name}
          </Text>
          <Text variant="label" numberOfLines={1}>
            {p.name}
          </Text>
        </View>
        {busy === p.id ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <Ionicons name={added ? 'checkmark-circle' : 'add-circle-outline'} size={22} color={colors.accent} />
        )}
      </Pressable>
    );
  };

  return (
    <Sheet visible={visible} onClose={onClose} onShow={loadBag}>
      <Text variant="title">{slot === 'morning' ? 'Sabah' : 'Akşam'} rutinine ekle</Text>
      <Input icon="search" value={q} onChangeText={setQ} placeholder="Ürün ara" autoCorrect={false} />
      <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
        {q.trim().length >= 2 ? (
          results.length ? results.map(row) : <Text muted>Sonuç yok.</Text>
        ) : bag === null ? (
          <ActivityIndicator color={colors.accent} />
        ) : bag.length ? (
          <>
            <Text variant="caption" muted>
              Çantandaki ürünler
            </Text>
            {bag.map(row)}
          </>
        ) : (
          <Text muted>Çantan boş. Yukarıdan ürün arayabilirsin.</Text>
        )}
      </ScrollView>
      <Button title="Tamam" onPress={onClose} />
    </Sheet>
  );
}

export default function RoutineScreen() {
  const { colors, spacing, radius, fonts } = useTheme();
  const { session } = useAuth();
  const userId = session!.user.id;
  const [slot, setSlot] = useState<Slot>(new Date().getHours() < 15 ? 'morning' : 'evening');
  const [data, setData] = useState<RoutineData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const today = localDay();

  const load = useCallback(() => {
    fetchRoutine(userId)
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [userId]);

  useEffect(load, [load]);

  const steps = useMemo(() => (data ? data.steps.filter((s) => s.slot === slot).sort((a, b) => a.position - b.position) : []), [data, slot]);
  const done = steps.filter((s) => data?.checks.get(s.id)?.has(today)).length;
  const days = data ? streak(steps.map((s) => s.id), data.checks) : 0;
  const tips = routineTips(slot, steps);

  const toggle = async (s: RoutineStep) => {
    if (!data) return;
    const was = !!data.checks.get(s.id)?.has(today);
    const next = new Map(data.checks);
    const set = new Set(next.get(s.id) ?? []);
    if (was) set.delete(today);
    else set.add(today);
    next.set(s.id, set);
    setData({ ...data, checks: next });
    try {
      await setChecked(s.id, userId, today, !was);
    } catch (e) {
      Alert.alert('Kaydedilemedi', (e as Error).message);
      load();
    }
  };

  const reorder = async (ordered: RoutineStep[]) => {
    if (!data) return;
    const pos = new Map(ordered.map((s, i) => [s.id, i + 1]));
    setData({ ...data, steps: data.steps.map((s) => (pos.has(s.id) ? { ...s, position: pos.get(s.id)! } : s)) });
    try {
      await saveOrder(ordered);
    } catch (e) {
      Alert.alert('Sıra kaydedilemedi', (e as Error).message);
      load();
    }
  };

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= steps.length) return;
    const next = [...steps];
    [next[i], next[j]] = [next[j], next[i]];
    reorder(next);
  };

  if (error) return <View style={{ padding: spacing.lg }}><ErrorBox message={error} onRetry={load} /></View>;
  if (!data) return <Loading />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => router.push('/reminders')} hitSlop={10} accessibilityLabel="Hatırlatıcılar">
              <Ionicons name="alarm-outline" size={24} color={colors.accent} />
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: 64 }}>
        <View style={{ flexDirection: 'row', backgroundColor: colors.cardAlt, borderRadius: radius.pill, padding: 4 }}>
          {SLOTS.map((s) => (
            <Pressable
              key={s.key}
              onPress={() => setSlot(s.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: slot === s.key }}
              style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: slot === s.key ? colors.card : 'transparent' }}
            >
              <Ionicons name={s.icon} size={16} color={slot === s.key ? colors.accent : colors.textMuted} />
              <Text style={{ fontFamily: fonts.semibold, color: slot === s.key ? colors.accent : colors.textMuted }}>{s.label}</Text>
            </Pressable>
          ))}
        </View>

        {steps.length > 0 && (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text variant="subtitle">
                Bugün {done}/{steps.length} adım
              </Text>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.cardAlt, overflow: 'hidden' }}>
                <View style={{ width: `${(done / steps.length) * 100}%`, height: 8, backgroundColor: done === steps.length ? colors.success : colors.accent }} />
              </View>
              {done === steps.length && (
                <Text variant="caption" color={colors.success}>
                  Harika, bugünkü {slot === 'morning' ? 'sabah' : 'akşam'} rutinini tamamladın!
                </Text>
              )}
            </View>
            <View style={{ alignItems: 'center' }}>
              <Text variant="title" color={days ? colors.accent : colors.textMuted}>
                🔥 {days}
              </Text>
              <Text variant="caption" muted>
                gün seri
              </Text>
            </View>
          </Card>
        )}

        {steps.length === 0 ? (
          <EmptyState
            icon={slot === 'morning' ? 'sunny-outline' : 'moon-outline'}
            title={`${slot === 'morning' ? 'Sabah' : 'Akşam'} rutinin henüz boş`}
            text="Kullandığın ürünleri sırayla ekle. Her gün adımları işaretledikçe serin büyür."
          >
            <Button title="Adım ekle" icon="add" onPress={() => setAdding(true)} />
          </EmptyState>
        ) : (
          <View style={{ gap: 10 }}>
            {steps.map((s, i) => {
              const checked = !!data.checks.get(s.id)?.has(today);
              return (
                <View
                  key={s.id}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.lg, backgroundColor: checked ? colors.successBg : colors.card, borderWidth: 1, borderColor: checked ? colors.successBg : colors.border }}
                >
                  <Pressable onPress={() => toggle(s)} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked }}>
                    <Ionicons name={checked ? 'checkmark-circle' : 'ellipse-outline'} size={30} color={checked ? colors.success : colors.accent} />
                  </Pressable>
                  <Pressable onPress={() => router.push(`/product/${s.product.id}`)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <ProductImage uri={s.product.image_urls[0] ?? null} name={s.product.name} size={44} />
                    <View style={{ flex: 1 }}>
                      <Text variant="caption" muted numberOfLines={1}>
                        {i + 1}. adım · {s.product.category.name}
                      </Text>
                      <Text variant="label" numberOfLines={2} style={{ textDecorationLine: checked ? 'line-through' : 'none' }}>
                        {s.product.name}
                      </Text>
                    </View>
                  </Pressable>
                  <View style={{ gap: 2 }}>
                    <Pressable onPress={() => move(i, -1)} disabled={i === 0} hitSlop={6} accessibilityLabel="Yukarı taşı">
                      <Ionicons name="chevron-up" size={20} color={i === 0 ? colors.border : colors.textMuted} />
                    </Pressable>
                    <Pressable onPress={() => move(i, 1)} disabled={i === steps.length - 1} hitSlop={6} accessibilityLabel="Aşağı taşı">
                      <Ionicons name="chevron-down" size={20} color={i === steps.length - 1 ? colors.border : colors.textMuted} />
                    </Pressable>
                  </View>
                  <Pressable
                    hitSlop={8}
                    accessibilityLabel="Adımı kaldır"
                    onPress={() =>
                      Alert.alert('Adım kaldırılsın mı?', s.product.name, [
                        { text: 'Vazgeç', style: 'cancel' },
                        { text: 'Kaldır', style: 'destructive', onPress: () => removeRoutineStep(s.id).then(load).catch((e: Error) => Alert.alert('Kaldırılamadı', e.message)) },
                      ])
                    }
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
                  </Pressable>
                </View>
              );
            })}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Adım ekle" icon="add" variant="secondary" onPress={() => setAdding(true)} style={{ flex: 1 }} />
              {steps.length > 1 && <Button title="Önerilen sıra" icon="swap-vertical" variant="secondary" onPress={() => reorder(suggestedOrder(steps))} style={{ flex: 1 }} />}
            </View>
          </View>
        )}

        {tips.map((t) => (
          <Card key={t} style={{ flexDirection: 'row', gap: 10, backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
            <Ionicons name="bulb-outline" size={18} color={colors.accent} />
            <Text variant="caption" style={{ flex: 1 }}>
              {t}
            </Text>
          </Card>
        ))}
      </ScrollView>

      <AddStepSheet
        visible={adding}
        slot={slot}
        existing={steps.map((s) => s.product.id)}
        onClose={() => {
          setAdding(false);
          load();
        }}
        onAdd={async (productId) => {
          try {
            await addRoutineStep(userId, slot, productId, steps.length + 1);
            await fetchRoutine(userId).then(setData);
          } catch (e) {
            Alert.alert('Eklenemedi', (e as Error).message);
          }
        }}
      />
    </View>
  );
}
