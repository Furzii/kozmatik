import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { formatPrice } from '@/lib/format';
import { softShadow, useTheme } from '@/lib/theme';
import type { ProductSummary } from '@/lib/types';
import { Stars } from './Stars';
import { Text } from './ui';

export function ProductImage({ uri, name, size }: { uri: string | null; name: string; size: number | '100%' }) {
  const { colors, fonts } = useTheme();
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, aspectRatio: 1, borderRadius: 14, backgroundColor: colors.cardAlt }}
        contentFit="cover"
        transition={150}
      />
    );
  }
  // Görsel yoksa ürün adının baş harfiyle şık bir yer tutucu
  return (
    <View
      style={{
        width: size,
        aspectRatio: 1,
        borderRadius: 14,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontFamily: fonts.title, fontSize: 28, color: colors.accent }}>
        {name.replace(/^Demo\s+/i, '').charAt(0)}
      </Text>
    </View>
  );
}

export function SuitabilityPill({ product, hasAllergens }: { product: ProductSummary; hasAllergens: boolean }) {
  const { colors } = useTheme();
  if (!hasAllergens) return null;
  const ok = product.is_suitable;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        alignSelf: 'flex-start',
        backgroundColor: ok ? colors.successBg : colors.warningBg,
        borderRadius: 999,
        paddingVertical: 3,
        paddingHorizontal: 8,
      }}
    >
      <Ionicons name={ok ? 'checkmark-circle' : 'alert-circle'} size={13} color={ok ? colors.success : colors.warning} />
      <Text variant="caption" color={ok ? colors.success : colors.warning}>
        {ok ? 'Sana uygun' : 'Alerjen içeriyor'}
      </Text>
    </View>
  );
}

/** Liste görünümünde kullanılan yatay ürün kartı */
export function ProductRow({ product }: { product: ProductSummary }) {
  const { colors, radius, fonts } = useTheme();
  const { wishlistIds, toggleList, allergenIds } = useAuth();
  const inWishlist = wishlistIds.has(product.id);

  return (
    <Pressable
      onPress={() => router.push(`/product/${product.id}`)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        gap: 14,
        backgroundColor: colors.card,
        borderRadius: radius.lg,
        padding: 12,
        borderWidth: 1,
        borderColor: colors.border,
        transform: [{ scale: pressed ? 0.99 : 1 }],
        ...softShadow,
      })}
    >
      <ProductImage uri={product.image_url} name={product.name} size={92} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="caption" muted style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>
          {product.brand_name}
        </Text>
        <Text variant="label" numberOfLines={2}>
          {product.name}
        </Text>
        {product.review_count > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Stars value={Number(product.avg_rating)} size={12} />
            <Text variant="caption" style={{ fontFamily: fonts.semibold }}>
              {Number(product.avg_rating).toFixed(1).replace('.', ',')}
            </Text>
            <Text variant="caption" muted>
              ({product.review_count})
            </Text>
          </View>
        ) : (
          <Text variant="caption" muted>
            Henüz yorum yok
          </Text>
        )}
        <SuitabilityPill product={product} hasAllergens={allergenIds.length > 0} />
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 }}>
          <Text variant="subtitle" color={colors.accent}>
            {formatPrice(product.min_price)}
          </Text>
          {product.min_price_store && (
            <Text variant="caption" muted numberOfLines={1} style={{ flexShrink: 1 }}>
              {product.min_price_store} · {product.store_count} mağaza
            </Text>
          )}
        </View>
      </View>
      <Pressable
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={inWishlist ? 'İstediklerimden çıkar' : 'İstediklerime ekle'}
        onPress={() =>
          toggleList(product.id, 'wishlist').catch((e: Error) => Alert.alert('Eklenemedi', e.message))
        }
      >
        <Ionicons name={inWishlist ? 'heart' : 'heart-outline'} size={22} color={colors.accent} />
      </Pressable>
    </Pressable>
  );
}

/** Ana sayfadaki yatay kaydırmalı listeler için dikey kart */
export function ProductTile({ product }: { product: ProductSummary }) {
  const { colors, fonts } = useTheme();
  const { allergenIds, wishlistIds, toggleList } = useAuth();
  const inWishlist = wishlistIds.has(product.id);
  const hasAllergens = allergenIds.length > 0;
  const rating = Number(product.avg_rating);

  return (
    <Pressable
      onPress={() => router.push(`/product/${product.id}`)}
      style={({ pressed }) => ({
        width: 158,
        backgroundColor: colors.card,
        borderRadius: 18,
        padding: 8,
        gap: 6,
        borderWidth: 1,
        borderColor: colors.border,
        transform: [{ scale: pressed ? 0.98 : 1 }],
        ...softShadow,
      })}
    >
      <View>
        <ProductImage uri={product.image_url} name={product.name} size="100%" />
        {hasAllergens && (
          <View
            style={{
              position: 'absolute',
              top: 6,
              left: 6,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 3,
              backgroundColor: product.is_suitable ? colors.successBg : colors.warningBg,
              borderRadius: 999,
              paddingHorizontal: 7,
              paddingVertical: 3,
            }}
          >
            <Ionicons name={product.is_suitable ? 'checkmark-circle' : 'alert-circle'} size={12} color={product.is_suitable ? colors.success : colors.warning} />
            <Text style={{ fontSize: 10, fontFamily: fonts.semibold, color: product.is_suitable ? colors.success : colors.warning }}>
              {product.is_suitable ? 'Uygun' : 'Alerjen'}
            </Text>
          </View>
        )}
        <Pressable
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={inWishlist ? 'İstediklerimden çıkar' : 'İstediklerime ekle'}
          onPress={() => toggleList(product.id, 'wishlist').catch((e: Error) => Alert.alert('Eklenemedi', e.message))}
          style={{ position: 'absolute', top: 6, right: 6, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', ...softShadow }}
        >
          <Ionicons name={inWishlist ? 'heart' : 'heart-outline'} size={17} color={colors.accent} />
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: 4, gap: 3 }}>
        <Text variant="caption" muted numberOfLines={1} style={{ textTransform: 'uppercase', letterSpacing: 0.6, fontSize: 11 }}>
          {product.brand_name}
        </Text>
        <Text variant="label" numberOfLines={2} style={{ minHeight: 40 }}>
          {product.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 16 }}>
          {product.review_count > 0 ? (
            <>
              <Ionicons name="star" size={12} color={colors.star} />
              <Text variant="caption" style={{ fontFamily: fonts.semibold }}>
                {rating.toFixed(1).replace('.', ',')}
              </Text>
              <Text variant="caption" muted>
                ({product.review_count})
              </Text>
            </>
          ) : (
            <Text variant="caption" muted>
              Henüz yorum yok
            </Text>
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 4, marginTop: 2 }}>
          <Text variant="subtitle" color={colors.accent}>
            {formatPrice(product.min_price)}
          </Text>
          {product.store_count > 1 && (
            <Text variant="caption" muted style={{ fontSize: 11 }}>
              {product.store_count} mağaza
            </Text>
          )}
        </View>
        {product.min_price_store && (
          <Text variant="caption" muted numberOfLines={1} style={{ fontSize: 11, marginTop: -2 }}>
            en ucuz {product.min_price_store}
          </Text>
        )}
      </View>
    </Pressable>
  );
}
