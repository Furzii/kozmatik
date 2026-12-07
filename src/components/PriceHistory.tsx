import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { fetchPriceHistory } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import { useTheme } from '@/lib/theme';
import { Card, Text } from './ui';

const DAYS = 90;

interface Day {
  day: string; // YYYY-MM-DD
  min: number;
}

/**
 * Her gün için mağazalar arasındaki en düşük fiyatı hesaplar.
 * Fiyat geçmişi yalnızca değişimleri tuttuğu için, bir mağazanın son bilinen fiyatı sonraki günlere taşınır.
 */
export function dailyMinimums(points: { price: number; recorded_at: string; store_id: number }[], days = DAYS): Day[] {
  if (!points.length) return [];
  const last = new Map<number, number>();
  const byDay = new Map<string, { store_id: number; price: number }[]>();
  for (const p of points) {
    const d = p.recorded_at.slice(0, 10);
    const list = byDay.get(d) ?? [];
    list.push({ store_id: p.store_id, price: Number(p.price) });
    byDay.set(d, list);
  }
  const first = new Date(points[0].recorded_at.slice(0, 10) + 'T00:00:00Z');
  const start = new Date(Math.max(first.getTime(), Date.now() - (days - 1) * 864e5));
  const out: Day[] = [];
  // Başlangıçtan önceki değişiklikleri de "son bilinen fiyat"a işle
  for (const [d, list] of [...byDay.entries()].sort()) {
    if (d < start.toISOString().slice(0, 10)) list.forEach((x) => last.set(x.store_id, x.price));
  }
  for (let t = start.getTime(); t <= Date.now(); t += 864e5) {
    const d = new Date(t).toISOString().slice(0, 10);
    byDay.get(d)?.forEach((x) => last.set(x.store_id, x.price));
    if (last.size) out.push({ day: d, min: Math.min(...last.values()) });
  }
  return out;
}

function shortDate(d: string) {
  return new Date(d + 'T12:00:00Z').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}

export function PriceHistory({ productId, currentMin }: { productId: string; currentMin: number | null }) {
  const { colors } = useTheme();
  const [days, setDays] = useState<Day[] | null>(null);

  useEffect(() => {
    let active = true;
    fetchPriceHistory(productId, DAYS + 60)
      .then((pts) => active && setDays(dailyMinimums(pts)))
      .catch(() => active && setDays([]));
    return () => {
      active = false;
    };
  }, [productId]);

  if (!days || currentMin == null) return null;

  const distinct = new Set(days.map((d) => d.min)).size;
  if (days.length < 2 || distinct < 2) {
    return (
      <Card style={{ flexDirection: 'row', gap: 10 }}>
        <Ionicons name="analytics-outline" size={20} color={colors.textMuted} />
        <Text variant="caption" muted style={{ flex: 1 }}>
          {days.length < 2
            ? 'Bu ürünün fiyat geçmişi birikiyor. Birkaç gün içinde fiyatın gerçekten indirimde olup olmadığını burada göreceksin.'
            : `Son ${days.length} gündür en düşük fiyat değişmedi: ${formatPrice(currentMin)}.`}
        </Text>
      </Card>
    );
  }

  const lows = days.map((d) => d.min);
  const lo = Math.min(...lows);
  const hi = Math.max(...lows);
  const lowDay = [...days].reverse().find((d) => d.min === lo)!;
  const avg = lows.reduce((s, v) => s + v, 0) / lows.length;
  const atLowest = currentMin <= lo;
  const belowAvg = currentMin < avg * 0.97;
  // En fazla 45 çubuk: uzun geçmişte günleri gruplayıp en düşüğünü al
  const step = Math.ceil(days.length / 45);
  const bars: Day[] = [];
  for (let i = 0; i < days.length; i += step) {
    const chunk = days.slice(i, i + step);
    bars.push({ day: chunk[0].day, min: Math.min(...chunk.map((c) => c.min)) });
  }
  const h = (v: number) => 12 + ((v - lo) / (hi - lo || 1)) * 60;

  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons
          name={atLowest ? 'trending-down' : belowAvg ? 'thumbs-up-outline' : 'time-outline'}
          size={20}
          color={atLowest || belowAvg ? colors.success : colors.textMuted}
        />
        <Text variant="label" color={atLowest || belowAvg ? colors.success : colors.text} style={{ flex: 1 }}>
          {atLowest
            ? `Şu an son ${days.length} günün en düşük fiyatında`
            : belowAvg
              ? 'Fiyat son dönem ortalamasının altında'
              : `Bu üründe en düşük fiyat ${formatPrice(lo)} oldu (${shortDate(lowDay.day)})`}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 76, gap: 2 }} accessibilityLabel="En düşük fiyatın günlere göre değişimi">
        {bars.map((b, i) => (
          <View
            key={b.day}
            style={{
              flex: 1,
              height: h(b.min),
              borderRadius: 2,
              backgroundColor: i === bars.length - 1 ? colors.accent : b.min === lo ? colors.success : colors.primary,
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="caption" muted>
          {shortDate(days[0].day)}
        </Text>
        <Text variant="caption" muted>
          En düşük {formatPrice(lo)} · en yüksek {formatPrice(hi)}
        </Text>
        <Text variant="caption" muted>
          Bugün
        </Text>
      </View>
    </Card>
  );
}
