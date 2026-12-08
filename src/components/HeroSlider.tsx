/**
 * Ana sayfanın üstündeki kayan kampanya alanı.
 * Kartlar kampanya ya da mağaza rengiyle renklenir, 5 saniyede bir kendiliğinden kayar;
 * kullanıcı parmağıyla kaydırınca otomatik kayma bir tur bekler.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, ImageBackground, Linking, Pressable, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Text } from '@/components/ui';
import type { Campaign } from '@/lib/api';
import { useTheme } from '@/lib/theme';

const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + (amount < 0 ? c : 255 - c) * amount)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, '0')).join('')}`;
}

const day = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** "Bugün son gün", "Cuma başlıyor", "3 gün kaldı" gibi kısa zaman etiketi */
export function campaignWhen(c: Pick<Campaign, 'starts_on' | 'ends_on'>): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = day(c.starts_on);
  const end = day(c.ends_on);
  const toStart = Math.round((start.getTime() - today.getTime()) / 864e5);
  const toEnd = Math.round((end.getTime() - today.getTime()) / 864e5);
  if (toStart > 0) {
    if (toStart === 1) return 'Yarın başlıyor';
    if (toStart < 7) return `${DAYS[start.getDay()]} başlıyor`;
    return `${start.getDate()} ${start.toLocaleDateString('tr-TR', { month: 'long' })}'da başlıyor`;
  }
  if (toEnd === 0) return 'Bugün son gün';
  if (toEnd === 1) return 'Yarın bitiyor';
  return `${toEnd} gün kaldı`;
}

function open(url: string | null) {
  if (!url) return;
  if (url.startsWith('/')) router.push(url as never);
  else if (/^https?:\/\//.test(url)) Linking.openURL(url).catch(() => undefined);
}

function Slide({ c, width }: { c: Campaign; width: number }) {
  const { colors, fonts } = useTheme();
  const base = c.color ?? c.store?.brand_color ?? colors.accent;
  const live = day(c.starts_on) <= new Date();

  const body = (
    <View style={{ flex: 1, padding: 20, flexDirection: 'row', gap: 12 }}>
      {/* Süs halkaları */}
      <View style={{ position: 'absolute', right: -40, top: -50, width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(255,255,255,0.10)' }} />
      <View style={{ position: 'absolute', right: 40, bottom: -70, width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.07)' }} />

      <View style={{ flex: 1, justifyContent: 'space-between' }}>
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {c.store && (
              <View style={{ backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                <Text style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 12 }}>{c.store.name}</Text>
              </View>
            )}
            <View style={{ backgroundColor: live ? '#fff' : 'rgba(0,0,0,0.18)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
              <Text style={{ color: live ? shade(base, -0.3) : '#fff', fontFamily: fonts.semibold, fontSize: 12 }}>
                {live ? '● ' : ''}
                {campaignWhen(c)}
              </Text>
            </View>
          </View>
          <Text numberOfLines={2} style={{ color: '#fff', fontFamily: fonts.title, fontSize: 24, lineHeight: 29 }}>
            {c.title}
          </Text>
          {c.description ? (
            <Text numberOfLines={2} style={{ color: 'rgba(255,255,255,0.88)', fontSize: 13, lineHeight: 18 }}>
              {c.description}
            </Text>
          ) : null}
        </View>
        {c.url && (
          <View style={{ alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, marginTop: 10 }}>
            <Text style={{ color: shade(base, -0.25), fontFamily: fonts.semibold, fontSize: 13 }}>{c.cta || 'İncele'} →</Text>
          </View>
        )}
      </View>

      {c.badge && (
        <View style={{ alignSelf: 'center', width: 92, height: 92, borderRadius: 46, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }], shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } }}>
          <Text
            adjustsFontSizeToFit
            numberOfLines={2}
            style={{ color: shade(base, -0.2), fontFamily: fonts.title, fontSize: c.badge.length <= 4 ? 30 : 17, textAlign: 'center', paddingHorizontal: 8 }}
          >
            {c.badge}
          </Text>
          {/^%|indirim/i.test(c.badge) && c.badge.length <= 4 && (
            <Text style={{ color: shade(base, -0.2), fontSize: 11, fontFamily: fonts.semibold, marginTop: -4 }}>indirim</Text>
          )}
        </View>
      )}
    </View>
  );

  return (
    <Pressable onPress={() => open(c.url)} disabled={!c.url} style={({ pressed }) => ({ width, height: 186, opacity: pressed ? 0.92 : 1 })}>
      <View style={{ flex: 1, borderRadius: 24, overflow: 'hidden' }}>
        {c.image_url ? (
          <ImageBackground source={{ uri: c.image_url }} style={{ flex: 1 }} resizeMode="cover">
            <LinearGradient colors={[`${base}F2`, `${shade(base, -0.35)}99`]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }}>
              {body}
            </LinearGradient>
          </ImageBackground>
        ) : (
          <LinearGradient colors={[shade(base, 0.12), base, shade(base, -0.32)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }}>
            {body}
          </LinearGradient>
        )}
      </View>
    </Pressable>
  );
}

export function HeroSlider({ items, inset }: { items: Campaign[]; inset: number }) {
  const { colors } = useTheme();
  const { width: screen } = useWindowDimensions();
  const width = screen - inset * 2;
  const gap = 12;
  const ref = useRef<FlatList<Campaign>>(null);
  const [index, setIndex] = useState(0);
  const pausedUntil = useRef(0);

  useEffect(() => {
    if (items.length < 2) return;
    const t = setInterval(() => {
      if (Date.now() < pausedUntil.current) return;
      setIndex((i) => {
        const next = (i + 1) % items.length;
        ref.current?.scrollToOffset({ offset: next * (width + gap), animated: true });
        return next;
      });
    }, 5000);
    return () => clearInterval(t);
  }, [items.length, width]);

  if (!items.length) return null;

  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setIndex(Math.round(e.nativeEvent.contentOffset.x / (width + gap)));
  };

  return (
    <View style={{ gap: 10, marginHorizontal: -inset }}>
      <FlatList
        ref={ref}
        data={items}
        keyExtractor={(c) => String(c.id)}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={width + gap}
        decelerationRate="fast"
        disableIntervalMomentum
        contentContainerStyle={{ paddingHorizontal: inset, gap }}
        onScrollBeginDrag={() => (pausedUntil.current = Date.now() + 8000)}
        onMomentumScrollEnd={onEnd}
        renderItem={({ item }) => <Slide c={item} width={width} />}
      />
      {items.length > 1 && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
          {items.map((c, i) => (
            <View key={c.id} style={{ width: i === index ? 20 : 6, height: 6, borderRadius: 3, backgroundColor: i === index ? colors.accent : colors.border }} />
          ))}
        </View>
      )}
    </View>
  );
}
