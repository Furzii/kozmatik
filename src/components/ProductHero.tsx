/**
 * Ürün sayfasının üst kısmı: kaydırılabilir görsel galerisi, marka/ad/puan
 * ve "en ucuz nerede" fiyat kartı.
 */
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { ProductImage } from '@/components/ProductCard';
import { Text } from '@/components/ui';
import { formatPrice } from '@/lib/format';
import { softShadow, useTheme } from '@/lib/theme';
import type { ProductDetail } from '@/lib/types';

function Gallery({ urls, name, inset }: { urls: string[]; name: string; inset: number }) {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const size = Math.min(260, width - 120);

  return (
    <View style={{ marginHorizontal: -inset, marginTop: -inset, backgroundColor: isDark ? colors.cardAlt : colors.primarySoft, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingVertical: 24, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', width: 260, height: 260, borderRadius: 130, backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.55)', top: -90, right: -70 }} />
      <View style={{ position: 'absolute', width: 160, height: 160, borderRadius: 80, backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.4)', bottom: -60, left: -40 }} />
      {urls.length > 1 ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        >
          {urls.map((u) => (
            <View key={u} style={{ width, alignItems: 'center' }}>
              <Image source={{ uri: u }} style={{ width: size, height: size, borderRadius: 22 }} contentFit="cover" transition={150} />
            </View>
          ))}
        </ScrollView>
      ) : (
        <View style={{ alignItems: 'center' }}>
          <View style={{ width: size, ...softShadow, borderRadius: 22 }}>
            <ProductImage uri={urls[0] ?? null} name={name} size={size} />
          </View>
        </View>
      )}
      {urls.length > 1 && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 14 }}>
          {urls.map((u, i) => (
            <View key={u} style={{ width: i === index ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === index ? colors.accent : colors.border }} />
          ))}
        </View>
      )}
    </View>
  );
}

function BestPrice({ product }: { product: ProductDetail }) {
  const { colors, fonts, radius } = useTheme();
  const inStock = product.prices.filter((p) => p.in_stock);
  if (!inStock.length) {
    return (
      <View style={{ padding: 16, borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Ionicons name="time-outline" size={22} color={colors.textMuted} />
        <Text muted style={{ flex: 1 }}>
          Şu an hiçbir mağazada stokta görünmüyor. Listene ekle, gelince haber verelim.
        </Text>
      </View>
    );
  }
  const total = (p: (typeof inStock)[number]) => Number(p.price) + Number(p.shipping_fee);
  const best = inStock[0];
  const worst = inStock.reduce((a, b) => (total(b) > total(a) ? b : a), best);
  const saving = total(worst) - total(best);
  const discount = best.old_price && Number(best.old_price) > Number(best.price) ? Math.round((1 - Number(best.price) / Number(best.old_price)) * 100) : 0;

  return (
    <View style={{ borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 12, ...softShadow }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="caption" muted>
            {best.price_note ? `${best.store.name} · ${best.price_note}` : `En ucuz · ${best.store.name}`}
            {Number(best.shipping_fee) > 0 ? ` · +${formatPrice(Number(best.shipping_fee))} kargo` : ''}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text style={{ fontFamily: fonts.title, fontSize: 30, lineHeight: 36, color: colors.accent }}>{formatPrice(Number(best.price))}</Text>
            {discount > 0 && (
              <Text variant="caption" muted style={{ textDecorationLine: 'line-through' }}>
                {formatPrice(Number(best.old_price))}
              </Text>
            )}
            {best.regular_price && Number(best.regular_price) > Number(best.price) ? (
              <Text variant="caption" muted>
                normal fiyat {formatPrice(Number(best.regular_price))}
              </Text>
            ) : null}
          </View>
        </View>
        {discount > 0 && (
          <View style={{ backgroundColor: colors.warning, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4, marginBottom: 6 }}>
            <Text style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 13 }}>%{discount}</Text>
          </View>
        )}
      </View>
      {inStock.length > 1 && saving >= 1 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.successBg, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 }}>
          <Ionicons name="trending-down" size={16} color={colors.success} />
          <Text variant="caption" color={colors.success} style={{ flex: 1 }}>
            {inStock.length} mağaza karşılaştırıldı · en pahalıya göre {formatPrice(saving)} daha ucuz
          </Text>
        </View>
      )}
      {best.url ? (
        <Pressable
          onPress={() => Linking.openURL(best.url!).catch(() => undefined)}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: best.store.brand_color ?? colors.accent, borderRadius: 999, paddingVertical: 13, opacity: pressed ? 0.85 : 1 })}
        >
          <Text style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 15 }}>{best.store.name} sitesinde gör</Text>
          <Ionicons name="open-outline" size={16} color="#fff" />
        </Pressable>
      ) : null}
    </View>
  );
}

export function ProductHero({ product, inset }: { product: ProductDetail; inset: number }) {
  const { colors, fonts } = useTheme();
  const rating = Number(product.avg_rating);

  return (
    <View style={{ gap: 16 }}>
      <Gallery urls={product.image_urls} name={product.name} inset={inset} />
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Pressable
            onPress={() => router.push(`/brand/${product.brand.id}`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.primarySoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}
          >
            <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: colors.accent, letterSpacing: 0.6 }}>{product.brand.name.toUpperCase()}</Text>
            <Ionicons name="chevron-forward" size={12} color={colors.accent} />
          </Pressable>
          <Text variant="caption" muted>
            {product.category.name}
            {product.size_value ? ` · ${Number(product.size_value)} ${product.size_unit}` : ''}
          </Text>
        </View>
        <Text variant="title" style={{ fontSize: 26, lineHeight: 32 }}>
          {product.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {product.review_count > 0 ? (
            <>
              <Ionicons name="star" size={16} color={colors.star} />
              <Text variant="label">{rating.toFixed(1).replace('.', ',')}</Text>
              <Text variant="caption" muted>
                · {product.review_count} yorum
              </Text>
            </>
          ) : (
            <Text variant="caption" muted>
              Henüz yorum yok, ilk yorumu sen yaz
            </Text>
          )}
        </View>
      </View>
      <BestPrice product={product} />
    </View>
  );
}
