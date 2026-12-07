import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';
import { fetchCategoryBySlug } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import { adviceFor, fetchWeather, hasLocationPermission, requestLocationPermission, type Weather } from '@/lib/weather';
import { Card, Text } from './ui';

/** Ana sayfa: konuma göre UV / nem / sıcaklık önerisi. Konum izni yalnızca kullanıcı dokununca istenir. */
export function WeatherCard() {
  const { colors, radius } = useTheme();
  const [state, setState] = useState<'checking' | 'ask' | 'loading' | 'ready' | 'error'>('checking');
  const [w, setW] = useState<Weather | null>(null);

  const load = async () => {
    setState('loading');
    try {
      setW(await fetchWeather());
      setState('ready');
    } catch {
      setState('error');
    }
  };

  useEffect(() => {
    hasLocationPermission()
      .then((ok) => (ok ? load() : setState('ask')))
      .catch(() => setState('ask'));
  }, []);

  const ask = async () => {
    const ok = await requestLocationPermission();
    if (ok) load();
    else Alert.alert('Konum izni verilmedi', 'Hava durumuna göre öneri için Ayarlar\'dan konum iznini açabilirsin.');
  };

  const openCategory = async (slug?: string) => {
    if (!slug) return;
    const c = await fetchCategoryBySlug(slug).catch(() => null);
    if (c) router.push({ pathname: '/(tabs)/search', params: { categoryId: c.id, categoryName: c.name } });
  };

  if (state === 'checking') return null;

  if (state === 'ask' || state === 'error') {
    return (
      <Pressable onPress={state === 'ask' ? ask : load} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.border }}>
        <Ionicons name="partly-sunny-outline" size={26} color={colors.accent} />
        <View style={{ flex: 1 }}>
          <Text variant="subtitle">{state === 'ask' ? 'Bugün cildin neye ihtiyaç duyuyor?' : 'Hava durumu alınamadı'}</Text>
          <Text variant="caption" muted>
            {state === 'ask' ? 'Konumuna göre UV ve nem önerisi almak için dokun' : 'Tekrar denemek için dokun'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.accent} />
      </Pressable>
    );
  }

  if (state === 'loading' || !w) {
    return (
      <Card style={{ alignItems: 'center' }}>
        <ActivityIndicator color={colors.accent} />
      </Card>
    );
  }

  const tips = adviceFor(w);
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="partly-sunny" size={20} color={colors.accent} />
        <Text variant="subtitle" style={{ flex: 1 }}>
          Bugün{w.place ? `, ${w.place}` : ''}
        </Text>
        <Text variant="caption" muted>
          {Math.round(w.temperature)}°C · nem %{Math.round(w.humidity)}
        </Text>
      </View>
      {tips.map((t) => (
        <Pressable
          key={t.title}
          disabled={!t.category}
          onPress={() => openCategory(t.category)}
          style={{ flexDirection: 'row', gap: 10, padding: 10, borderRadius: radius.md, backgroundColor: t.tone === 'warn' ? colors.warningBg : t.tone === 'ok' ? colors.successBg : colors.cardAlt }}
        >
          <Ionicons name={t.icon} size={18} color={t.tone === 'warn' ? colors.warning : t.tone === 'ok' ? colors.success : colors.accent} />
          <View style={{ flex: 1 }}>
            <Text variant="label" color={t.tone === 'warn' ? colors.warning : colors.text}>
              {t.title}
            </Text>
            <Text variant="caption" muted>
              {t.text}
            </Text>
          </View>
          {t.category ? <Ionicons name="chevron-forward" size={16} color={colors.textMuted} /> : null}
        </Pressable>
      ))}
      <Text variant="caption" muted style={{ textAlign: 'right' }}>
        Hava verisi: Open-Meteo
      </Text>
    </Card>
  );
}
