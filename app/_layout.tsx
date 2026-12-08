import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { PlayfairDisplay_600SemiBold, PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import { useFonts } from 'expo-font';
import { Stack, router, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { registerPush } from '@/lib/push';
import { setupNotificationHandling } from '@/lib/reminders';
import { useTheme } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
setupNotificationHandling();

/** Oturum ve onboarding durumuna göre doğru ekrana yönlendirir. */
function AuthGate() {
  const { session, profile, loading } = useAuth();
  const segments = useSegments();
  const { colors, fonts, isDark } = useTheme();

  useEffect(() => {
    if (loading) return;
    const group = segments[0];
    const inAuth = group === '(auth)';
    const inOnboarding = group === 'onboarding';

    if (!session) {
      if (!inAuth) router.replace('/(auth)/login');
      return;
    }
    if (!profile) return; // profil yükleniyor
    if (!profile.onboarding_completed) {
      if (!inOnboarding) router.replace('/onboarding');
      return;
    }
    if (inAuth) router.replace('/(tabs)');
  }, [session, profile, loading, segments]);

  // Giriş yapmış ve kurulumu bitmiş kullanıcının telefonunu anlık bildirimlere kaydet
  const ready = !!session && !!profile?.onboarding_completed;
  useEffect(() => {
    if (ready) registerPush().catch(() => undefined);
  }, [ready, session?.user.id]);

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync().catch(() => undefined);
  }, [loading]);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.accent,
          headerTitleStyle: { fontFamily: fonts.semibold, color: colors.text },
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="product/[id]" options={{ title: '' }} />
        <Stack.Screen name="review/[productId]" options={{ title: 'Yorum yaz', presentation: 'modal' }} />
        <Stack.Screen name="post/new" options={{ title: 'Yeni paylaşım', presentation: 'modal' }} />
        <Stack.Screen name="post/[id]" options={{ title: 'Paylaşım' }} />
        <Stack.Screen name="user/[id]" options={{ title: '' }} />
        <Stack.Screen name="posts" options={{ title: 'Paylaşımlar' }} />
        <Stack.Screen name="color" options={{ title: 'Renk analizi' }} />
        <Stack.Screen name="note" options={{ title: '' }} />
        <Stack.Screen name="gift" options={{ title: 'Hediye bulucu' }} />
        <Stack.Screen name="reminders" options={{ title: 'Hatırlatıcılar' }} />
        <Stack.Screen name="notifications" options={{ title: 'Bildirimler' }} />
        <Stack.Screen name="routine" options={{ title: 'Bakım rutinim' }} />
        <Stack.Screen name="compare" options={{ title: 'Karşılaştır' }} />
        <Stack.Screen name="brand/[id]" options={{ title: '' }} />
        <Stack.Screen name="ingredient/[id]" options={{ title: 'İçerik' }} />
        <Stack.Screen name="scan" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="profile-edit" options={{ title: 'Cilt profilim', presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    PlayfairDisplay_600SemiBold,
    PlayfairDisplay_700Bold,
  });

  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
