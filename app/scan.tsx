import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { fetchProductIdByBarcode, requestBarcode } from '@/lib/api';
import { useTheme } from '@/lib/theme';

type State =
  | { kind: 'scanning' }
  | { kind: 'looking'; code: string }
  | { kind: 'missing'; code: string; requested: boolean }
  | { kind: 'error'; message: string };

export default function ScanScreen() {
  const { colors, radius, spacing } = useTheme();
  const { session } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [state, setState] = useState<State>({ kind: 'scanning' });
  const busy = useRef(false);
  const insets = useSafeAreaInsets();

  const onScanned = async ({ data }: BarcodeScanningResult) => {
    if (busy.current) return;
    const code = data.replace(/\D/g, '');
    if (code.length < 6) return;
    busy.current = true;
    setState({ kind: 'looking', code });
    try {
      const id = await fetchProductIdByBarcode(code);
      if (id) {
        router.replace(`/product/${id}`);
        return;
      }
      setState({ kind: 'missing', code, requested: false });
    } catch (e) {
      setState({ kind: 'error', message: (e as Error).message });
    }
  };

  const again = () => {
    busy.current = false;
    setState({ kind: 'scanning' });
  };

  // Güvenli alanın (çentik / Dynamic Island) altında, kolay erişilen geri düğmesi
  const close = (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
      hitSlop={14}
      accessibilityRole="button"
      accessibilityLabel="Geri"
      style={{
        position: 'absolute',
        top: insets.top + 12,
        left: spacing.lg,
        zIndex: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: 'rgba(0,0,0,0.55)',
        borderRadius: 22,
        paddingVertical: 8,
        paddingLeft: 10,
        paddingRight: 16,
      }}
    >
      <Ionicons name="chevron-back" size={22} color="#fff" />
      <Text style={{ color: '#fff', fontWeight: '600' }}>Geri</Text>
    </Pressable>
  );

  if (!permission) return <View style={{ flex: 1, backgroundColor: '#000' }} />;

  if (!permission.granted) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background, padding: spacing.xl, justifyContent: 'center', gap: 16 }}>
        <Ionicons name="barcode-outline" size={48} color={colors.accent} style={{ alignSelf: 'center' }} />
        <Text variant="title" style={{ textAlign: 'center' }}>
          Barkod okutmak için kamera izni gerekiyor
        </Text>
        <Text muted style={{ textAlign: 'center' }}>
          Mağazada ürünün barkodunu okutunca fiyatlarını, yorumlarını ve sana uygun olup olmadığını anında görürsün.
        </Text>
        {permission.canAskAgain ? (
          <Button title="Kameraya izin ver" onPress={requestPermission} />
        ) : (
          <Button title="Ayarları aç" onPress={() => Linking.openSettings()} />
        )}
        <Button title="Vazgeç" variant="ghost" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
        onBarcodeScanned={state.kind === 'scanning' ? onScanned : undefined}
      />
      {close}
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        {/* Nişan çerçevesi */}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: '78%', aspectRatio: 1.6, borderWidth: 3, borderColor: colors.primary, borderRadius: radius.lg }} />
          <Text style={{ color: '#fff', marginTop: 16, textAlign: 'center', textShadowColor: '#000', textShadowRadius: 6 }}>
            Ürünün barkodunu çerçevenin içine getir
          </Text>
        </View>

        {state.kind !== 'scanning' && (
          <View style={{ margin: spacing.lg, backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.xl, gap: 12 }}>
            {state.kind === 'looking' && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <ActivityIndicator color={colors.accent} />
                <Text>{state.code} aranıyor…</Text>
              </View>
            )}
            {state.kind === 'missing' && (
              <>
                <Text variant="subtitle">Bu ürün henüz Kozmatik'te yok</Text>
                <Text muted>
                  Barkod: {state.code}.{' '}
                  {state.requested
                    ? 'Talebini aldık, ürünü en kısa sürede ekleyeceğiz.'
                    : 'Eklenmesini istersen talebini ekibimize iletelim.'}
                </Text>
                {!state.requested && session && (
                  <Button
                    title="Eklenmesini iste"
                    icon="add-circle-outline"
                    onPress={() =>
                      requestBarcode(state.code, session.user.id)
                        .then(() => setState({ ...state, requested: true }))
                        .catch((e: Error) => setState({ kind: 'error', message: e.message }))
                    }
                  />
                )}
                <Button title="Başka ürün okut" variant="secondary" onPress={again} />
                <Button title="Kapat" variant="ghost" onPress={() => router.back()} />
              </>
            )}
            {state.kind === 'error' && (
              <>
                <Text color={colors.warning}>Bir sorun oluştu: {state.message}</Text>
                <Button title="Tekrar dene" variant="secondary" onPress={again} />
              </>
            )}
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}
