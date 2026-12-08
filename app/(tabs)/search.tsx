import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProductRow } from '@/components/ProductCard';
import { Chip, EmptyState, ErrorBox, Input, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { fetchSubCategories, searchBrandsAndIngredients, searchProducts, type QuickMatches } from '@/lib/api';
import { SORT_OPTIONS } from '@/lib/options';
import { useTheme } from '@/lib/theme';
import type { Category, ProductSummary, SortOption } from '@/lib/types';

const PAGE = 20;

export default function SearchScreen() {
  const { colors, spacing } = useTheme();
  const { profile, allergenIds } = useAuth();
  const params = useLocalSearchParams<{ categoryId?: string; categoryName?: string; sort?: SortOption }>();

  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [category, setCategory] = useState<{ id: number; name: string } | null>(null);
  const [subCategories, setSubCategories] = useState<Category[]>([]);
  const [subCategory, setSubCategory] = useState<number | null>(null);
  const [sort, setSort] = useState<SortOption>('relevance');
  const [onlySuitable, setOnlySuitable] = useState(false);
  const [vegan, setVegan] = useState(false);
  const [crueltyFree, setCrueltyFree] = useState(false);
  const [halal, setHalal] = useState(false);
  const [matches, setMatches] = useState<QuickMatches>({ brands: [], ingredients: [] });

  const [items, setItems] = useState<ProductSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  // Profildeki tercihleri varsayılan filtre yap
  useEffect(() => {
    setOnlySuitable(!!profile?.hide_unsuitable);
    setVegan(!!profile?.prefers_vegan);
    setCrueltyFree(!!profile?.prefers_cruelty_free);
    setHalal(!!profile?.prefers_halal);
  }, [profile]);

  // Ana sayfadan gelen kategori veya sıralama
  useEffect(() => {
    if (params.categoryId) {
      setCategory({ id: Number(params.categoryId), name: params.categoryName ?? '' });
      setSubCategory(null);
    }
    if (params.sort) setSort(params.sort);
  }, [params.categoryId, params.categoryName, params.sort]);

  useEffect(() => {
    if (!category) return setSubCategories([]);
    fetchSubCategories(category.id).then(setSubCategories).catch(() => setSubCategories([]));
  }, [category]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  const load = useCallback(
    async (offset: number) => {
      const id = ++requestId.current;
      setLoading(true);
      setError(null);
      try {
        const res = await searchProducts({
          query: debounced,
          categoryId: subCategory ?? category?.id ?? null,
          onlySuitable,
          vegan,
          crueltyFree,
          halal,
          sort,
          limit: PAGE,
          offset,
        });
        if (id !== requestId.current) return; // eski istek, yok say
        setItems((prev) => (offset === 0 ? res : [...prev, ...res]));
        setHasMore(res.length === PAGE);
      } catch (e) {
        if (id === requestId.current) setError((e as Error).message);
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [debounced, category, subCategory, onlySuitable, vegan, crueltyFree, halal, sort],
  );

  useEffect(() => {
    load(0);
  }, [load]);

  useEffect(() => {
    let alive = true;
    searchBrandsAndIngredients(debounced)
      .then((m) => alive && setMatches(m))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [debounced]);

  const header = (
    <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Input
            icon="search"
            value={query}
            onChangeText={setQuery}
            placeholder="Ürün, marka veya içerik ara"
            returnKeyType="search"
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
        </View>
        <Pressable
          onPress={() => router.push('/scan')}
          accessibilityLabel="Barkod okut"
          style={{ backgroundColor: colors.accent, borderRadius: 12, padding: 12 }}
        >
          <Ionicons name="barcode-outline" size={22} color={colors.onAccent} />
        </Pressable>
      </View>

      {(matches.brands.length > 0 || matches.ingredients.length > 0) && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
          {matches.brands.map((b) => (
            <Chip key={`b${b.id}`} label={`${b.name} markası`} icon="pricetag-outline" onPress={() => router.push(`/brand/${b.id}`)} />
          ))}
          {matches.ingredients.map((i) => (
            <Chip key={`i${i.id}`} label={i.common_name ?? i.inci_name} icon="flask-outline" onPress={() => router.push(`/ingredient/${i.id}`)} />
          ))}
        </ScrollView>
      )}

      {category && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip
            label={`${category.name} ✕`}
            selected
            onPress={() => {
              setCategory(null);
              setSubCategory(null);
            }}
          />
          {subCategories.map((s) => (
            <Chip key={s.id} label={s.name} selected={subCategory === s.id} onPress={() => setSubCategory(subCategory === s.id ? null : s.id)} />
          ))}
        </ScrollView>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {allergenIds.length > 0 && (
          <Chip label="Bana uygun" icon="shield-checkmark-outline" selected={onlySuitable} onPress={() => setOnlySuitable(!onlySuitable)} />
        )}
        <Chip label="Vegan" icon="leaf-outline" selected={vegan} onPress={() => setVegan(!vegan)} />
        <Chip label="Cruelty-free" icon="paw-outline" selected={crueltyFree} onPress={() => setCrueltyFree(!crueltyFree)} />
        <Chip label="Helal" selected={halal} onPress={() => setHalal(!halal)} />
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {SORT_OPTIONS.map((o) => (
          <Chip key={o.value} label={o.label} selected={sort === o.value} onPress={() => setSort(o.value)} />
        ))}
      </ScrollView>

      {error && <ErrorBox message={error} onRetry={() => load(0)} />}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={items}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => <ProductRow product={item} />}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        ListHeaderComponent={header}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (!loading && hasMore && items.length > 0) load(items.length);
        }}
        ListEmptyComponent={
          loading ? null : (
            <EmptyState
              icon="search"
              title="Sonuç bulunamadı"
              text="Farklı bir kelime dene ya da filtreleri azalt."
            />
          )
        }
        ListFooterComponent={
          loading ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
          ) : items.length > 0 && !hasMore ? (
            <Text variant="caption" muted style={{ textAlign: 'center', marginTop: 16 }}>
              {items.length} ürün listelendi
            </Text>
          ) : null
        }
      />
    </SafeAreaView>
  );
}
