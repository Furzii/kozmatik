/**
 * "Apple ile devam et" düğmesi (yalnızca iPhone'da görünür).
 * Apple'ın verdiği kimlik belgesiyle Supabase'e giriş yapar; e-posta doğrulaması gerekmez.
 */
import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { Text } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { translateAuthError } from '@/lib/authErrors';
import { useTheme } from '@/lib/theme';

export function AppleSignIn() {
  const { colors, isDark } = useTheme();
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setAvailable).catch(() => undefined);
  }, []);

  if (!available) return null;

  const signIn = async () => {
    try {
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      });
      if (!cred.identityToken) throw new Error('Apple kimlik bilgisi alınamadı.');
      const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken });
      if (error) throw error;

      // Apple adı yalnızca ilk girişte verir; varsa profile yaz. E-posta gizlendiyse kod gibi görünen ad yerine nazik bir ad koy.
      const given = cred.fullName?.givenName?.trim();
      const family = cred.fullName?.familyName?.trim();
      const name = given ? (family ? `${given} ${family.charAt(0)}.` : given) : null;
      const relay = data.user?.email?.endsWith('privaterelay.appleid.com');
      if (data.user && (name || relay)) {
        const { data: p } = await supabase.from('profiles').select('display_name, onboarding_completed').eq('id', data.user.id).maybeSingle();
        if (p && !p.onboarding_completed) {
          await supabase.from('profiles').update({ display_name: name ?? 'Kozmatik üyesi' }).eq('id', data.user.id);
        }
      }
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'ERR_REQUEST_CANCELED') return;
      Alert.alert('Apple ile giriş yapılamadı', translateAuthError((e as Error).message));
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
        <Text variant="caption" muted>
          ya da
        </Text>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      </View>
      <AppleAuthentication.AppleAuthenticationButton
        buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
        buttonStyle={isDark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
        cornerRadius={14}
        style={{ height: 50 }}
        onPress={signIn}
      />
    </View>
  );
}
