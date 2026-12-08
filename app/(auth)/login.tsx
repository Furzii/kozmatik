import { Link } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';
import { AppleSignIn } from '@/components/AppleSignIn';
import { Button, Input, Screen, Text } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { translateAuthError } from '@/lib/authErrors';
import { useTheme } from '@/lib/theme';

export default function LoginScreen() {
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const login = async () => {
    if (!email || !password) return Alert.alert('Eksik bilgi', 'E-posta ve şifreni gir.');
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) Alert.alert('Giriş yapılamadı', translateAuthError(error.message));
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen contentStyle={{ flexGrow: 1, justifyContent: 'center', gap: 28 }}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Text variant="display" color={colors.accent} style={{ fontSize: 40, lineHeight: 48 }}>
            Kozmatik
          </Text>
          <Text muted style={{ textAlign: 'center' }}>
            Sana uygun ürünü bul, en ucuz yerden al.
          </Text>
        </View>

        <View style={{ gap: 14 }}>
          <Input
            label="E-posta"
            icon="mail-outline"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            placeholder="ornek@mail.com"
          />
          <Input
            label="Şifre"
            icon="lock-closed-outline"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="password"
            placeholder="••••••••"
          />
          <Link href="/(auth)/forgot" style={{ alignSelf: 'flex-end' }}>
            <Text variant="label" color={colors.accent}>
              Şifremi unuttum
            </Text>
          </Link>
          <Button title="Giriş yap" onPress={login} loading={busy} />
          <AppleSignIn />
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
          <Text muted>Hesabın yok mu?</Text>
          <Link href="/(auth)/register">
            <Text variant="label" color={colors.accent}>
              Kayıt ol
            </Text>
          </Link>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
