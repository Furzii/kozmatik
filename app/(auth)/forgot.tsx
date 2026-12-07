import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Input, Screen, Text } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { translateAuthError } from '@/lib/authErrors';

export default function ForgotScreen() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!email.trim()) return Alert.alert('Eksik bilgi', 'E-posta adresini gir.');
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    setBusy(false);
    if (error) return Alert.alert('Gönderilemedi', translateAuthError(error.message));
    Alert.alert('E-posta gönderildi', 'Şifreni sıfırlamak için gelen kutundaki linke tıkla.');
    router.back();
  };

  return (
    <Screen contentStyle={{ flexGrow: 1, justifyContent: 'center', gap: 24 }}>
      <View style={{ gap: 6 }}>
        <Text variant="display">Şifreni mi unuttun?</Text>
        <Text muted>E-posta adresini yaz, sana sıfırlama linki gönderelim.</Text>
      </View>
      <Input
        label="E-posta"
        icon="mail-outline"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="ornek@mail.com"
      />
      <Button title="Link gönder" onPress={send} loading={busy} />
      <Button title="Geri dön" variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
