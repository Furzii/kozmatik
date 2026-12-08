/**
 * Telefonun kendi (yerel) hatırlatıcıları: rutin saatleri ve ürün ömrü.
 * Sunucu ya da Apple bildirim anahtarı gerektirmez; telefon kapalı internetsizken de çalışır.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { expiryInfo } from './bag';

export interface ReminderPrefs {
  morning: string | null; // "08:30" ya da kapalıysa null
  evening: string | null;
  bagExpiry: boolean;
}

const KEY = 'kozmatik-reminders-v1';
export const DEFAULT_PREFS: ReminderPrefs = { morning: null, evening: null, bagExpiry: true };
export const MORNING_TIMES = ['07:00', '07:30', '08:00', '08:30', '09:00', '10:00'];
export const EVENING_TIMES = ['20:00', '21:00', '21:30', '22:00', '22:30', '23:00'];

export async function loadPrefs(): Promise<ReminderPrefs> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function savePrefs(p: ReminderPrefs) {
  await AsyncStorage.setItem(KEY, JSON.stringify(p));
}

/** Uygulama açılışında bir kez: bildirim gösterim ayarı ve dokununca ilgili ekrana gitme */
export function setupNotificationHandling() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync('hatirlatici', {
      name: 'Hatırlatıcılar',
      importance: Notifications.AndroidImportance.DEFAULT,
    }).catch(() => undefined);
  }
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const trigger = r.notification.request.trigger as { payload?: { url?: unknown } } | null;
    const url = r.notification.request.content.data?.url ?? trigger?.payload?.url;
    if (typeof url === 'string') router.push(url as never);
  });
  return () => sub.remove();
}

/** İzin ister; verilmişse true */
export async function ensurePermission(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) return false;
  const res = await Notifications.requestPermissionsAsync();
  return res.granted;
}

const ROUTINE_IDS = { morning: 'routine-morning', evening: 'routine-evening' } as const;

export async function applyRoutineReminders(p: ReminderPrefs) {
  for (const slot of ['morning', 'evening'] as const) {
    await Notifications.cancelScheduledNotificationAsync(ROUTINE_IDS[slot]).catch(() => undefined);
    const time = p[slot];
    if (!time) continue;
    const [hour, minute] = time.split(':').map(Number);
    await Notifications.scheduleNotificationAsync({
      identifier: ROUTINE_IDS[slot],
      content: {
        title: slot === 'morning' ? 'Günaydın ☀️' : 'İyi akşamlar 🌙',
        body: slot === 'morning' ? 'Sabah bakım rutinin seni bekliyor. Güneş kremini unutma!' : 'Akşam rutinini yapıp serini korumaya ne dersin?',
        data: { url: '/routine' },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: 'hatirlatici' },
    });
  }
}

export interface BagReminderItem {
  productId: string;
  name: string;
  openedAt: string | null;
  paoMonths: number | null;
}

/** Çantam'daki ürünler için: süresi dolmadan 7 gün önce ve dolduğu gün saat 10:00'da hatırlat */
export async function applyBagReminders(items: BagReminderItem[], enabled: boolean) {
  const pending = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
  await Promise.all(
    pending.filter((n) => n.identifier.startsWith('bag-')).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  if (!enabled) return;
  const now = Date.now();
  const plans: { id: string; date: Date; title: string; body: string }[] = [];
  for (const it of items) {
    const info = expiryInfo(it.openedAt, it.paoMonths);
    if (!info.expiresAt) continue;
    const at10 = (d: Date) => new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 10, 0, 0);
    const due = at10(info.expiresAt);
    const weekBefore = new Date(due.getTime() - 7 * 864e5);
    if (weekBefore.getTime() > now)
      plans.push({ id: `bag-${it.productId}-7`, date: weekBefore, title: 'Ürün ömrü dolmak üzere', body: `${it.name} için 1 hafta kaldı. Yenisini almadan fiyatlara göz at.` });
    if (due.getTime() > now)
      plans.push({ id: `bag-${it.productId}-0`, date: due, title: 'Ürünün kullanım süresi doldu', body: `${it.name} açıldığından beri önerilen süreyi doldurdu. Yenilemeni öneririz.` });
  }
  // iOS en fazla 64 bekleyen bildirime izin verir; en yakın 40 tanesini kur
  plans.sort((a, b) => a.date.getTime() - b.date.getTime());
  for (const p of plans.slice(0, 40)) {
    await Notifications.scheduleNotificationAsync({
      identifier: p.id,
      content: { title: p.title, body: p.body, data: { url: '/(tabs)/lists' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.date, channelId: 'hatirlatici' },
    });
  }
}

/**
 * Çantam'ı sunucudan okuyup ürün ömrü hatırlatıcılarını yeniden kurar.
 * İzin daha önce verilmediyse hiçbir şey yapmaz (izin isteme penceresi açmaz).
 */
export async function syncBagReminders(userId: string) {
  const perm = await Notifications.getPermissionsAsync().catch(() => null);
  if (!perm?.granted) return;
  const prefs = await loadPrefs();
  const { fetchMyLists, searchProducts } = await import('./api');
  const bag = (await fetchMyLists(userId)).find((l) => l.kind === 'bag');
  const items = bag?.list_items ?? [];
  const names = items.length ? await searchProducts({ ids: items.map((i) => i.product_id), limit: 50 }) : [];
  await applyBagReminders(
    items.map((i) => ({
      productId: i.product_id,
      name: names.find((n) => n.id === i.product_id)?.name ?? 'Çantandaki bir ürün',
      openedAt: i.opened_at,
      paoMonths: i.pao_months,
    })),
    prefs.bagExpiry,
  );
}
