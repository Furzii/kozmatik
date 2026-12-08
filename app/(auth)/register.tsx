import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';
import { AppleSignIn } from '@/components/AppleSignIn';
import { Button, Input, Screen, Text } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { translateAuthError } from '@/lib/authErrors';

export default function RegisterScreen() {
  const { colors } = useTheme();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const register = async () => {
    if (!name.trim() || !email.trim()) return Alert.alert('Eksik bilgi', 'Adını ve e-postanı gir.');
    if (password.length < 8) return Alert.alert('Şifre çok kısa', 'Şifren en az 8 karakter olmalı.');
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: name.trim() } },
    });
    setBusy(false);
    if (error) return Alert.alert('Kayıt olunamadı', translateAuthError(error.message));
    if (!data.session) {
      Alert.alert('Neredeyse tamam', 'E-postana bir doğrulama linki gönderdik. Linke tıkladıktan sonra giriş yapabilirsin.');
      router.replace('/(auth)/login');
    }
    // Oturum açıldıysa yönlendirmeyi AuthGate yapar (onboarding'e gider).
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen contentStyle={{ flexGrow: 1, justifyContent: 'center', gap: 24 }}>
        <View style={{ gap: 6 }}>
          <Text variant="display">Aramıza hoş geldin</Text>
          <Text muted>Birkaç saniyede hesabını oluştur, sonra seni biraz tanıyalım.</Text>
        </View>

        <View style={{ gap: 14 }}>
          <Input label="Adın" icon="person-outline" value={name} onChangeText={setName} placeholder="Ayşe" autoComplete="name" />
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
            autoComplete="new-password"
            placeholder="En az 8 karakter"
          />
          <Button title="Kayıt ol" onPress={register} loading={busy} />
          <AppleSignIn />
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
          <Text muted>Zaten hesabın var mı?</Text>
          <Link href="/(auth)/login">
            <Text variant="label" color={colors.accent}>
              Giriş yap
            </Text>
          </Link>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
