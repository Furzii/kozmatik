import { Ionicons } from '@expo/vector-icons';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { FragranceSection } from '@/components/FragranceSection';
import { ListPicker } from '@/components/ListPicker';
import { PriceHistory } from '@/components/PriceHistory';
import { QASection } from '@/components/QASection';
import { PriceTable } from '@/components/PriceTable';
import { ProductImage, ProductTile } from '@/components/ProductCard';
import { ReviewCard } from '@/components/ReviewCard';
import { Stars } from '@/components/Stars';
import { Button, Card, Chip, ChipRow, EmptyState, ErrorBox, Loading, SectionHeader, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import {
  fetchConflicts,
  fetchMyVotes,
  fetchProduct,
  fetchReviews,
  reportReview,
  searchProducts,
  setVote,
} from '@/lib/api';
import { suitsSeason } from '@/lib/colorSeason';
import { MAX_COMPARE, compareStore, useCompareIds } from '@/lib/compareStore';
import { fetchFeed, type Post } from '@/lib/social';
import { SKIN_TYPES, labelsOf } from '@/lib/options';
import { useTheme } from '@/lib/theme';
import type { Conflict, ProductDetail, ProductSummary, Review } from '@/lib/types';

function SuitabilityBanner({ conflicts, hasAllergens }: { conflicts: Conflict[]; hasAllergens: boolean }) {
  const { colors, radius } = useTheme();
  if (!hasAllergens) {
    return (
      <Pressable
        onPress={() => router.push('/profile-edit')}
        style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: radius.md, backgroundColor: colors.cardAlt }}
      >
        <Ionicons name="information-circle-outline" size={20} color={colors.textMuted} />
        <Text variant="caption" muted style={{ flex: 1 }}>
          Alerjen ve hassasiyetlerini eklersen bu ürünün sana uygun olup olmadığını söyleriz. Eklemek için dokun.
        </Text>
      </Pressable>
    );
  }
  if (!conflicts.length) {
    return (
      <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: radius.md, backgroundColor: colors.successBg }}>
        <Ionicons name="checkmark-circle" size={22} color={colors.success} />
        <View style={{ flex: 1 }}>
          <Text variant="subtitle" color={colors.success}>
            Senin için uygun
          </Text>
          <Text variant="caption" color={colors.success}>
            İçeriğinde işaretlediğin alerjenlerden hiçbiri yok.
          </Text>
        </View>
      </View>
    );
  }
  // Alerjen grubuna göre topla: "Parfüm / koku: PARFUM, LINALOOL"
  const grouped = conflicts.reduce<Record<string, string[]>>((acc, c) => {
    (acc[c.allergen_name] ??= []).push(c.ingredient_name);
    return acc;
  }, {});
  return (
    <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: radius.md, backgroundColor: colors.warningBg }}>
      <Ionicons name="alert-circle" size={22} color={colors.warning} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="subtitle" color={colors.warning}>
          Bu ürün sana uygun olmayabilir
        </Text>
        {Object.entries(grouped).map(([name, ings]) => (
          <Text key={name} variant="caption" color={colors.warning}>
            {name}: {ings.join(', ')}
          </Text>
        ))}
      </View>
    </View>
  );
}

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing } = useTheme();
  const { session, profile, allergenIds, wishlistIds, favoriteIds, toggleList } = useAuth();
  const userId = session?.user.id;

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [votes, setVotes] = useState<Record<string, boolean>>({});
  const [alternatives, setAlternatives] = useState<ProductSummary[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [posts, setPosts] = useState<Post[]>([]);
  const compareIds = useCompareIds();
  const [mySkinOnly, setMySkinOnly] = useState(false);
  const [showAllIngredients, setShowAllIngredients] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReviews = useCallback(
    async (onlyMine: boolean) => {
      const r = await fetchReviews(id, onlyMine ? profile?.skin_types : null);
      setReviews(r);
      if (userId) setVotes(await fetchMyVotes(r.map((x) => x.id), userId));
    },
    [id, profile?.skin_types, userId],
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      const [p, c] = await Promise.all([fetchProduct(id), fetchConflicts(id)]);
      setProduct(p);
      setConflicts(c);
      fetchFeed({ productId: p.id, limit: 6 }).then(setPosts).catch(() => setPosts([]));
      // Aynı kategoride, daha ucuz ve (alerjen girdiyse) sana uygun ürünler
      const inStock = p.prices.filter((x) => x.in_stock).map((x) => Number(x.price));
      const myMin = inStock.length ? Math.min(...inStock) : null;
      searchProducts({ categoryId: p.category.id, onlySuitable: allergenIds.length > 0, sort: 'price_asc', limit: 12 })
        .then((list) =>
          setAlternatives(
            list.filter((x) => x.id !== p.id && x.min_price != null && (myMin == null || Number(x.min_price) < myMin)).slice(0, 8),
          ),
        )
        .catch(() => setAlternatives([]));
      await loadReviews(mySkinOnly);
    } catch (e) {
      setError((e as Error).message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, loadReviews, allergenIds.length]);

  // Yorum yazıp geri dönünce de güncellensin
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const conflictIngredients = useMemo(() => new Set(conflicts.map((c) => c.ingredient_name)), [conflicts]);

  if (error) {
    return (
      <View style={{ padding: spacing.lg }}>
        <ErrorBox message={error} onRetry={load} />
      </View>
    );
  }
  if (!product) return <Loading />;

  const inWishlist = wishlistIds.has(product.id);
  const inFavorites = favoriteIds.has(product.id);
  const myReview = reviews.find((r) => r.user_id === userId);
  const skinLabel = labelsOf(SKIN_TYPES, profile?.skin_types);
  const ingredients = showAllIngredients ? product.ingredients : product.ingredients.slice(0, 6);
  const badges = [
    product.is_vegan && 'Vegan',
    product.is_cruelty_free && 'Cruelty-free',
    product.is_halal && 'Helal',
    product.is_organic && 'Organik',
    product.brand.is_local && 'Yerli marka',
  ].filter(Boolean) as string[];

  const toggle = (kind: 'wishlist' | 'favorites') =>
    toggleList(product.id, kind).catch((e: Error) => Alert.alert('Güncellenemedi', e.message));

  const vote = async (reviewId: string, helpful: boolean | null) => {
    if (!userId) return;
    try {
      await setVote(reviewId, userId, helpful);
      await loadReviews(mySkinOnly);
    } catch (e) {
      Alert.alert('Oy verilemedi', (e as Error).message);
    }
  };

  const report = async (reviewId: string, reason: string) => {
    if (!userId) return;
    try {
      await reportReview(reviewId, userId, reason);
      Alert.alert('Teşekkürler', 'Şikâyetin ekibimize iletildi.');
    } catch (e) {
      Alert.alert('Gönderilemedi', (e as Error).message);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 18 }}>
              <Pressable onPress={() => toggle('favorites')} hitSlop={8} accessibilityLabel="Favorilere ekle">
                <Ionicons name={inFavorites ? 'star' : 'star-outline'} size={22} color={colors.accent} />
              </Pressable>
              <Pressable onPress={() => toggle('wishlist')} hitSlop={8} accessibilityLabel="İstediklerime ekle">
                <Ionicons name={inWishlist ? 'heart' : 'heart-outline'} size={23} color={colors.accent} />
              </Pressable>
            </View>
          ),
        }}
      />
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.xl, paddingBottom: 64 }}
      >
        {/* Üst bilgi */}
        <View style={{ gap: spacing.md }}>
          <View style={{ alignItems: 'center' }}>
            <ProductImage uri={product.image_urls[0] ?? null} name={product.name} size={220} />
          </View>
          <View style={{ gap: 4 }}>
            <Text variant="caption" muted style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
              <Text variant="caption" color={colors.accent} onPress={() => router.push(`/brand/${product.brand.id}`)} style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
                {product.brand.name} ›
              </Text>
              {' · '}
              {product.category.name}
            </Text>
            <Text variant="title">{product.name}</Text>
            {product.size_value && (
              <Text variant="caption" muted>
                {Number(product.size_value)} {product.size_unit}
              </Text>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <Stars value={Number(product.avg_rating)} size={16} />
              <Text variant="label">{Number(product.avg_rating).toFixed(1)}</Text>
              <Text variant="caption" muted>
                ({product.review_count} yorum)
              </Text>
            </View>
          </View>
          {badges.length > 0 && (
            <ChipRow>
              {badges.map((b) => (
                <Chip key={b} label={b} tone="success" />
              ))}
            </ChipRow>
          )}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Listeye ekle" icon="add-circle-outline" variant="secondary" onPress={() => setPickerOpen(true)} style={{ flex: 1 }} />
            <Button
              title={compareIds.includes(product.id) ? 'Karşılaştırmada' : 'Karşılaştır'}
              icon={compareIds.includes(product.id) ? 'checkmark' : 'git-compare-outline'}
              variant="secondary"
              onPress={() => {
                const added = compareStore.toggle(product.id);
                if (added && compareStore.get().length === 1) {
                  Alert.alert('Karşılaştırmaya eklendi', `Başka bir ürünün sayfasında da "Karşılaştır"a bas. En fazla ${MAX_COMPARE} ürün yan yana görebilirsin.`);
                }
              }}
              style={{ flex: 1 }}
            />
          </View>
          {compareIds.length >= 2 && (
            <Button title={`${compareIds.length} ürünü karşılaştır`} icon="git-compare" onPress={() => router.push('/compare')} />
          )}
          {product.recall_note ? (
            <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 12, backgroundColor: colors.warningBg }}>
              <Ionicons name="warning" size={22} color={colors.warning} />
              <View style={{ flex: 1 }}>
                <Text variant="subtitle" color={colors.warning}>
                  Önemli uyarı
                </Text>
                <Text variant="caption" color={colors.warning}>
                  {product.recall_note}
                </Text>
              </View>
            </View>
          ) : null}
          <SuitabilityBanner conflicts={conflicts} hasAllergens={allergenIds.length > 0} />
          {profile?.is_pregnant && product.is_pregnancy_safe === false && (
            <Text variant="caption" color={colors.warning}>
              Bu ürün hamilelik ve emzirme döneminde önerilmiyor.
            </Text>
          )}
        </View>

        {/* Renkler */}
        {product.shades.length > 0 && (
          <View>
            <SectionHeader title={`Renkler (${product.shades.length})`} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
              {product.shades.map((s) => (
                <View key={s.id} style={{ alignItems: 'center', gap: 6, width: 72 }}>
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: s.hex ?? colors.cardAlt,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}
                  />
                  <Text variant="caption" numberOfLines={2} style={{ textAlign: 'center' }}>
                    {s.name}
                  </Text>
                  {suitsSeason(s.hex, profile?.color_season) && (
                    <Text variant="caption" color={colors.success} style={{ fontSize: 11 }}>
                      ✓ Yakışır
                    </Text>
                  )}
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        <FragranceSection product={product} />

        {/* Fiyat karşılaştırma */}
        <View>
          <SectionHeader title="Fiyat karşılaştırma" />
          <PriceTable prices={product.prices} size={product.size_value} unit={product.size_unit} />
          <View style={{ marginTop: 12 }}>
            <PriceHistory
              productId={product.id}
              currentMin={(() => {
                const s = product.prices.filter((x) => x.in_stock).map((x) => Number(x.price));
                return s.length ? Math.min(...s) : null;
              })()}
            />
          </View>
        </View>

        {/* Daha ucuz alternatifler */}
        {alternatives.length > 0 && (
          <View>
            <SectionHeader title="Daha ucuz alternatifler" />
            <Text variant="caption" muted style={{ marginTop: -6, marginBottom: 12 }}>
              Aynı kategoride{allergenIds.length > 0 ? ', sana uygun ve' : ''} daha uygun fiyatlı ürünler
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
              {alternatives.map((a) => (
                <ProductTile key={a.id} product={a} />
              ))}
            </ScrollView>
          </View>
        )}

        {/* Açıklama */}
        {product.description ? (
          <View>
            <SectionHeader title="Ürün hakkında" />
            <Text>{product.description}</Text>
          </View>
        ) : null}

        {/* İçerik */}
        {product.ingredients.length > 0 && (
          <View>
            <SectionHeader title="İçindekiler" />
            <Card style={{ gap: 12 }}>
              {ingredients.map(({ ingredient: ing }) => {
                const bad = conflictIngredients.has(ing.inci_name);
                return (
                  <Pressable key={ing.id} onPress={() => router.push(`/ingredient/${ing.id}`)} style={{ flexDirection: 'row', gap: 10 }}>
                    <Ionicons
                      name={bad ? 'alert-circle' : 'ellipse'}
                      size={bad ? 16 : 7}
                      color={bad ? colors.warning : colors.primary}
                      style={{ marginTop: bad ? 2 : 7, width: 16, textAlign: 'center' }}
                    />
                    <View style={{ flex: 1 }}>
                      <Text variant="label" color={bad ? colors.warning : colors.text}>
                        {ing.common_name ?? ing.inci_name}
                        {ing.common_name ? (
                          <Text variant="caption" muted>
                            {'  '}
                            {ing.inci_name}
                          </Text>
                        ) : null}
                      </Text>
                      {ing.description ? (
                        <Text variant="caption" muted>
                          {ing.description}
                          {ing.comedogenic_rating != null && ing.comedogenic_rating >= 3
                            ? ` Gözenek tıkama riski: ${ing.comedogenic_rating}/5.`
                            : ''}
                        </Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.textMuted} style={{ alignSelf: 'center' }} />
                  </Pressable>
                );
              })}
              {product.ingredients.length > 6 && (
                <Pressable onPress={() => setShowAllIngredients(!showAllIngredients)}>
                  <Text variant="label" color={colors.accent}>
                    {showAllIngredients ? 'Daha az göster' : `Tümünü göster (${product.ingredients.length})`}
                  </Text>
                </Pressable>
              )}
            </Card>
          </View>
        )}

        {/* Bu ürünle yapılan paylaşımlar */}
        <View>
          <SectionHeader
            title="Paylaşımlar"
            action={posts.length ? 'Tümünü gör' : undefined}
            onAction={() => router.push({ pathname: '/posts', params: { productId: product.id, name: product.name } })}
          />
          {posts.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {posts.map((p) => (
                <Pressable key={p.id} onPress={() => router.push(`/post/${p.id}`)} style={{ width: 120, gap: 4 }}>
                  {p.photo_urls[0] ? (
                    <Image source={{ uri: p.photo_urls[0] }} style={{ width: 120, height: 120, borderRadius: 12, backgroundColor: colors.cardAlt }} />
                  ) : (
                    <View style={{ width: 120, height: 120, borderRadius: 12, backgroundColor: colors.primarySoft, padding: 10 }}>
                      <Text variant="caption" numberOfLines={6}>
                        {p.body}
                      </Text>
                    </View>
                  )}
                  <Text variant="caption" muted numberOfLines={1}>
                    {p.author.display_name} · ♥ {p.like_count}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <Text muted style={{ marginBottom: 4 }}>
              Bu ürünle henüz paylaşım yapılmadı.
            </Text>
          )}
          <Button
            title="Bu ürünle paylaş"
            icon="camera-outline"
            variant="ghost"
            onPress={() => router.push({ pathname: '/post/new', params: { productId: product.id } })}
          />
        </View>

        <QASection productId={product.id} />

        {/* Yorumlar */}
        <View style={{ gap: 12 }}>
          <SectionHeader title="Yorumlar" />
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Chip
              label="Tümü"
              selected={!mySkinOnly}
              onPress={() => {
                setMySkinOnly(false);
                loadReviews(false);
              }}
            />
            {skinLabel ? (
              <Chip
                label={`Benim gibi ${skinLabel.toLocaleLowerCase('tr-TR')} ciltliler`}
                icon="people-outline"
                selected={mySkinOnly}
                onPress={() => {
                  setMySkinOnly(true);
                  loadReviews(true);
                }}
              />
            ) : null}
          </View>

          <Button
            title={myReview ? 'Yorumumu düzenle' : 'Yorum yaz'}
            icon="create-outline"
            variant="secondary"
            onPress={() => router.push(`/review/${product.id}`)}
          />

          {reviews.length === 0 ? (
            <EmptyState
              icon="chatbubble-ellipses-outline"
              title={mySkinOnly ? 'Senin cilt tipinden yorum yok' : 'Henüz yorum yok'}
              text="İlk yorumu sen yaz, başkalarına yol göster."
            />
          ) : (
            reviews.map((r) => (
              <ReviewCard
                key={r.id}
                review={r}
                isMine={r.user_id === userId}
                myVote={votes[r.id]}
                onVote={(h) => vote(r.id, h)}
                onReport={(reason) => report(r.id, reason)}
              />
            ))
          )}
        </View>
      </ScrollView>
      <ListPicker productId={product.id} visible={pickerOpen} onClose={() => setPickerOpen(false)} />
    </>
  );
}
