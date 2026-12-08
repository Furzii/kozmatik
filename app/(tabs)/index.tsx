import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProductTile } from '@/components/ProductCard';
import { ErrorBox, SectionHeader, Text, type IconName } from '@/components/ui';
import { HeroSlider } from '@/components/HeroSlider';
import { WeatherCard } from '@/components/WeatherCard';
import { useAuth } from '@/context/AuthContext';
import { fetchCampaigns, fetchLocalBrandProducts, fetchTopCategories, searchProducts, type Campaign } from '@/lib/api';
import { unreadCount } from '@/lib/inbox';
import { SKIN_TYPES, labelsOf } from '@/lib/options';
import { pastel, softShadow, useTheme } from '@/lib/theme';
import type { Category, ProductSummary } from '@/lib/types';

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return 'İyi geceler';
  if (h < 12) return 'Günaydın';
  if (h < 18) return 'İyi günler';
  return 'İyi akşamlar';
}

function HorizontalProducts({ items }: { items: ProductSummary[] }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -16, marginVertical: -6 }}
      contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingVertical: 6 }}
    >
      {items.map((p) => (
        <ProductTile key={p.id} product={p} />
      ))}
    </ScrollView>
  );
}

export default function HomeScreen() {
  const { colors, spacing, radius, fonts, isDark } = useTheme();
  const { profile, allergenIds } = useAuth();
  const [allCats, setAllCats] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [forYou, setForYou] = useState<ProductSummary[]>([]);
  const [topRated, setTopRated] = useState<ProductSummary[]>([]);
  const [budget, setBudget] = useState<ProductSummary[]>([]);
  const [local, setLocal] = useState<ProductSummary[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [unread, setUnread] = useState(0);

  useFocusEffect(
    useCallback(() => {
      unreadCount().then(setUnread);
    }, []),
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      const prefs = {
        onlySuitable: allergenIds.length > 0,
        vegan: profile?.prefers_vegan,
        crueltyFree: profile?.prefers_cruelty_free,
        halal: profile?.prefers_halal,
      };
      const [c, f, t, b] = await Promise.all([
        fetchTopCategories(),
        searchProducts({ ...prefs, sort: 'rating', limit: 10 }),
        searchProducts({ onlySuitable: profile?.hide_unsuitable, sort: 'rating', limit: 10 }),
        searchProducts({ onlySuitable: profile?.hide_unsuitable, sort: 'price_asc', limit: 10 }),
      ]);
      setCategories(c);
      setForYou(f);
      setTopRated(t);
      setBudget(b);
      // İkincil bölümler: hata olursa ana sayfayı bozmasın
      fetchLocalBrandProducts().then(setLocal).catch(() => setLocal([]));
      fetchCampaigns().then(setCampaigns).catch(() => setCampaigns([]));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [profile, allergenIds]);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const skin = labelsOf(SKIN_TYPES, profile?.skin_types);
  // Slider: öne çıkarılan ve 14 gün içinde başlayacak kampanyalar; geri kalanı takvimde
  const soon = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  const featured = campaigns.filter((c) => c.is_featured && c.starts_on <= soon);
  const calendar = campaigns.filter((c) => !featured.includes(c));

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.xl, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <View style={{ gap: 4, flex: 1 }}>
            <Text muted>{greeting()},</Text>
            <Text variant="display">{profile?.display_name || 'güzel insan'}</Text>
          </View>
          <Pressable onPress={() => router.push('/notifications')} hitSlop={10} accessibilityLabel={`Bildirimler, ${unread} okunmamış`} style={{ padding: 6 }}>
            <Ionicons name={unread ? 'notifications' : 'notifications-outline'} size={26} color={colors.accent} />
            {unread > 0 && (
              <View style={{ position: 'absolute', top: 0, right: 0, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.warning, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{unread > 99 ? '99+' : unread}</Text>
              </View>
            )}
          </Pressable>
        </View>

        <Pressable
          onPress={() => router.push('/(tabs)/search')}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            backgroundColor: colors.card,
            borderRadius: radius.pill,
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: 18,
            paddingVertical: 14,
            ...softShadow,
          }}
        >
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <Text muted style={{ flex: 1 }}>
            Ruj, şampuan, marka ara...
          </Text>
          <Pressable onPress={() => router.push('/scan')} hitSlop={10} accessibilityLabel="Barkod okut">
            <Ionicons name="barcode-outline" size={22} color={colors.accent} />
          </Pressable>
        </Pressable>

        <HeroSlider items={featured} inset={spacing.lg} />

        {error && <ErrorBox message={error} onRetry={load} />}

        <WeatherCard />

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[
            { icon: new Date().getHours() < 15 ? 'sunny' : 'moon', label: new Date().getHours() < 15 ? 'Sabah rutini' : 'Akşam rutini', to: '/routine' },
            { icon: 'gift', label: 'Hediye bulucu', to: '/gift' },
            { icon: 'barcode', label: 'Barkod tara', to: '/scan' },
            { icon: 'color-palette', label: 'Renk analizi', to: '/color' },
          ].map((q, i) => {
            const p = pastel(i, isDark);
            return (
              <Pressable
                key={q.to}
                onPress={() => router.push(q.to as never)}
                style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 8, paddingVertical: 14, borderRadius: radius.lg, backgroundColor: p.bg, opacity: pressed ? 0.85 : 1 })}
              >
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFFB3', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={q.icon as IconName} size={21} color={p.fg} />
                </View>
                <Text variant="caption" numberOfLines={2} style={{ textAlign: 'center', fontFamily: fonts.semibold, color: p.fg, fontSize: 11.5, lineHeight: 14 }}>
                  {q.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View>
          <SectionHeader
            title="Kategoriler"
            action={categories.length > 8 ? (allCats ? 'Daha az' : 'Tümü') : undefined}
            onAction={() => setAllCats(!allCats)}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
            {(allCats ? categories : categories.slice(0, 8)).map((c, i) => {
              const p = pastel(i, isDark);
              return (
                <Pressable
                  key={c.id}
                  onPress={() => router.push({ pathname: '/(tabs)/search', params: { categoryId: c.id, categoryName: c.name } })}
                  style={({ pressed }) => ({ width: '25%', alignItems: 'center', gap: 6, opacity: pressed ? 0.75 : 1 })}
                >
                  <View style={{ width: 62, height: 62, borderRadius: 20, backgroundColor: p.bg, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name={c.icon as IconName} size={26} color={p.fg} />
                  </View>
                  <Text variant="caption" numberOfLines={2} style={{ textAlign: 'center', paddingHorizontal: 2, lineHeight: 15 }}>
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {forYou.length > 0 && (
          <View>
            <SectionHeader title="Sana özel" />
            <Text variant="caption" muted style={{ marginTop: -6, marginBottom: 12 }}>
              {[skin && `${skin} cilt`, allergenIds.length > 0 && 'alerjenlerin', 'tercihlerin'].filter(Boolean).join(', ')}{' '}
              dikkate alındı
            </Text>
            <HorizontalProducts items={forYou} />
          </View>
        )}

        {calendar.length > 0 && (
          <View>
            <SectionHeader title="Kampanya takvimi" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
              {calendar.map((c) => {
                const today = new Date().toISOString().slice(0, 10);
                const active = c.starts_on <= today;
                const days = Math.ceil((new Date(c.starts_on).getTime() - Date.now()) / 864e5);
                const fmt = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
                return (
                  <View key={c.id} style={{ width: 230, padding: 14, borderRadius: radius.lg, backgroundColor: active ? colors.accent : colors.card, borderWidth: 1, borderColor: active ? colors.accent : colors.border, gap: 6 }}>
                    <Text variant="caption" color={active ? colors.onAccent : colors.accent}>
                      {active ? 'ŞU AN AKTİF' : days <= 1 ? 'YARIN BAŞLIYOR' : `${days} GÜN SONRA`}
                    </Text>
                    <Text variant="subtitle" color={active ? colors.onAccent : colors.text}>
                      {c.title}
                    </Text>
                    <Text variant="caption" color={active ? colors.onAccent : colors.textMuted} numberOfLines={3}>
                      {c.description}
                    </Text>
                    <Text variant="caption" color={active ? colors.onAccent : colors.textMuted}>
                      {fmt(c.starts_on)} - {fmt(c.ends_on)}
                      {c.store ? ` · ${c.store.name}` : ''}
                    </Text>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        )}

        {topRated.length > 0 && (
          <View>
            <SectionHeader title="En beğenilenler" action="Tümü" onAction={() => router.push({ pathname: '/(tabs)/search', params: { sort: 'rating' } })} />
            <HorizontalProducts items={topRated} />
          </View>
        )}

        {local.length > 0 && (
          <View>
            <SectionHeader title="Yerli markalar" />
            <Text variant="caption" muted style={{ marginTop: -6, marginBottom: 12 }}>
              Türkiye'de üretilen markaların en beğenilenleri
            </Text>
            <HorizontalProducts items={local} />
          </View>
        )}

        {budget.length > 0 && (
          <View>
            <SectionHeader title="Bütçe dostu" action="Tümü" onAction={() => router.push({ pathname: '/(tabs)/search', params: { sort: 'price_asc' } })} />
            <HorizontalProducts items={budget} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
