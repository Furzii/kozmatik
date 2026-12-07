/** Hava durumuna göre bakım önerisi. Veri: Open-Meteo (ücretsiz, anahtar gerektirmez). */
import * as Location from 'expo-location';

export interface Weather {
  uvMax: number;
  uvNow: number;
  humidity: number;
  temperature: number;
  place: string | null;
}

export interface Advice {
  icon: 'sunny' | 'water' | 'snow' | 'thermometer' | 'leaf';
  title: string;
  text: string;
  tone: 'warn' | 'info' | 'ok';
  /** Bu öneriye uygun ürünleri aramak için kategori kısa adı */
  category?: string;
}

export async function hasLocationPermission() {
  const p = await Location.getForegroundPermissionsAsync();
  return p.granted;
}

export async function requestLocationPermission() {
  const p = await Location.requestForegroundPermissionsAsync();
  return p.granted;
}

export async function fetchWeather(): Promise<Weather> {
  const pos = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
  const { latitude, longitude } = pos.coords;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(3)}&longitude=${longitude.toFixed(3)}` +
    '&current=temperature_2m,relative_humidity_2m,uv_index&daily=uv_index_max&forecast_days=1&timezone=auto';
  const res = await fetch(url);
  if (!res.ok) throw new Error('Hava durumu alınamadı');
  const j = await res.json();
  let place: string | null = null;
  try {
    const g = await Location.reverseGeocodeAsync({ latitude, longitude });
    place = g[0]?.city ?? g[0]?.subregion ?? g[0]?.region ?? null;
  } catch {
    place = null;
  }
  return {
    uvMax: Number(j.daily?.uv_index_max?.[0] ?? 0),
    uvNow: Number(j.current?.uv_index ?? 0),
    humidity: Number(j.current?.relative_humidity_2m ?? 0),
    temperature: Number(j.current?.temperature_2m ?? 0),
    place,
  };
}

/** Basit, anlaşılır öneriler. UV sınıfları Dünya Sağlık Örgütü ölçeğine göre. */
export function adviceFor(w: Weather): Advice[] {
  const out: Advice[] = [];
  const uv = Math.round(w.uvMax);
  if (uv >= 8) out.push({ icon: 'sunny', tone: 'warn', title: `UV çok yüksek (${uv})`, text: 'SPF 50+ güneş kremi sür, 2 saatte bir yenile. 11:00-16:00 arası gölgede kal.', category: 'yuz-gunes' });
  else if (uv >= 6) out.push({ icon: 'sunny', tone: 'warn', title: `UV yüksek (${uv})`, text: 'Dışarı çıkmadan 15 dakika önce SPF 30-50 güneş kremi sür, gün içinde yenile.', category: 'yuz-gunes' });
  else if (uv >= 3) out.push({ icon: 'sunny', tone: 'info', title: `UV orta (${uv})`, text: 'Bulutlu olsa bile güneş kremi sürmeyi unutma.', category: 'yuz-gunes' });
  else out.push({ icon: 'leaf', tone: 'ok', title: `UV düşük (${uv})`, text: 'Bugün güneş zayıf. Yine de sabah rutininde nemlendiricili bir SPF iyi olur.' });

  if (w.humidity >= 75) out.push({ icon: 'water', tone: 'info', title: `Nem yüksek (%${Math.round(w.humidity)})`, text: 'Saçların kabarabilir: durulanmayan krem ya da kabarma karşıtı serum kullan. Makyajda hafif, mat ürünleri tercih et.', category: 'sekillendirici' });
  else if (w.humidity <= 35) out.push({ icon: 'water', tone: 'info', title: `Hava kuru (%${Math.round(w.humidity)})`, text: 'Cildin ve dudakların kuruyabilir: daha zengin bir nemlendirici ve dudak bakımı kullan.', category: 'nemlendirici' });

  if (w.temperature <= 5) out.push({ icon: 'snow', tone: 'info', title: `Soğuk (${Math.round(w.temperature)}°C)`, text: 'Soğuk ve rüzgâr cilt bariyerini zorlar. El kremini yanından ayırma.', category: 'el-ayak' });
  else if (w.temperature >= 30) out.push({ icon: 'thermometer', tone: 'info', title: `Sıcak (${Math.round(w.temperature)}°C)`, text: 'Hafif dokulu ürünler kullan, suya dayanıklı maskara ve fondöten tercih et.' });
  return out;
}
