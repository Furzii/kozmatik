/**
 * Anlık bildirimler (beğeni, yorum, takipçi, cevap, fiyat düşüşü).
 * Telefonun Apple bildirim anahtarını sunucuya kaydeder; sunucu yeni bildirimde telefona gönderir.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

const KEY = 'kozmatik-push-v1';

export async function pushEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEY).catch(() => null)) !== 'off';
}

async function deviceToken(): Promise<string | null> {
  try {
    const t = await Notifications.getDevicePushTokenAsync();
    return typeof t.data === 'string' ? t.data : null;
  } catch {
    return null;
  }
}

/** Giriş yapılınca çağrılır. İzin daha önce sorulmadıysa bir kez sorar. */
export async function registerPush(askPermission = true): Promise<boolean> {
  if (Platform.OS === 'web' || !(await pushEnabled())) return false;
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted && perm.canAskAgain && askPermission) perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return false;
  const token = await deviceToken();
  if (!token) return false;
  const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
  return !error;
}

/** Çıkışta ya da kullanıcı kapatınca: bu telefonun anahtarını sil */
export async function unregisterPush() {
  const token = await deviceToken();
  if (token) await supabase.from('push_tokens').delete().eq('token', token);
}

export async function setPushEnabled(on: boolean): Promise<boolean> {
  await AsyncStorage.setItem(KEY, on ? 'on' : 'off');
  if (on) return registerPush(true);
  await unregisterPush();
  return true;
}
