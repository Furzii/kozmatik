import { useState, type ReactNode } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import { OPENED_OPTIONS, PAO_OPTIONS, isoDaysAgo } from '@/lib/bag';
import { formatPrice } from '@/lib/format';
import { useTheme } from '@/lib/theme';
import type { ProductSummary } from '@/lib/types';
import { Button, Chip, ChipRow, Input, Text } from './ui';

/** Alttan/ortadan açılan basit pencere kabı */
export function Sheet({ visible, onClose, onShow, children }: { visible: boolean; onClose: () => void; onShow?: () => void; children: ReactNode }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onShow={onShow}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: spacing.xl }}>
          <Pressable onPress={() => undefined} style={{ backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.xl, gap: 14, maxHeight: '85%' }}>
            {children}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

async function run(fn: () => Promise<void>, setBusy: (b: boolean) => void, onDone: () => void) {
  setBusy(true);
  try {
    await fn();
    onDone();
  } catch (e) {
    Alert.alert('Kaydedilemedi', (e as Error).message);
  } finally {
    setBusy(false);
  }
}

// ---------------------------------------------------------------------
// Hedef fiyat
// ---------------------------------------------------------------------
export function TargetPriceModal({
  product,
  current,
  onClose,
  onSave,
}: {
  product: ProductSummary | null;
  current: number | null;
  onClose: () => void;
  onSave: (value: number | null) => Promise<void>;
}) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Sheet visible={!!product} onClose={onClose} onShow={() => setValue(current ? String(current) : '')}>
      <Text variant="title">Hedef fiyat</Text>
      <Text muted>
        {product?.name}
        {product?.min_price != null ? ` şu an en ucuz ${formatPrice(product.min_price)}.` : ''} Fiyat hedefinin altına düşünce
        listende işaretlenir.
      </Text>
      <Input
        value={value}
        onChangeText={(t) => setValue(t.replace(/[^0-9,.]/g, ''))}
        keyboardType="decimal-pad"
        placeholder="Örn. 70"
        icon="pricetag-outline"
        autoFocus
      />
      <Button
        title="Kaydet"
        loading={busy}
        onPress={() => {
          const n = Number(value.replace(',', '.'));
          if (!n || n <= 0) return Alert.alert('Geçersiz tutar', 'Sıfırdan büyük bir fiyat yaz.');
          run(() => onSave(Math.round(n * 100) / 100), setBusy, onClose);
        }}
      />
      {current != null && <Button title="Hedefi kaldır" variant="ghost" onPress={() => run(() => onSave(null), setBusy, onClose)} />}
    </Sheet>
  );
}

// ---------------------------------------------------------------------
// Çantam: açılış tarihi ve kullanım ömrü
// ---------------------------------------------------------------------
export function BagItemModal({
  product,
  openedAt,
  pao,
  onClose,
  onSave,
}: {
  product: ProductSummary | null;
  openedAt: string | null;
  pao: number | null;
  onClose: () => void;
  onSave: (patch: { opened_at: string | null; pao_months: number | null }) => Promise<void>;
}) {
  const [opened, setOpened] = useState<string | null>(openedAt);
  const [months, setMonths] = useState<number | null>(pao);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      visible={!!product}
      onClose={onClose}
      onShow={() => {
        setOpened(openedAt);
        setMonths(pao);
      }}
    >
      <Text variant="title">Ürün ömrü</Text>
      <Text muted>{product?.name}</Text>
      <Text variant="label">Ne zaman açtın?</Text>
      <ChipRow>
        {OPENED_OPTIONS.map((o) => {
          const v = isoDaysAgo(o.daysAgo);
          return <Chip key={o.label} label={o.label} selected={opened === v} onPress={() => setOpened(v)} />;
        })}
      </ChipRow>
      {opened && !OPENED_OPTIONS.some((o) => isoDaysAgo(o.daysAgo) === opened) && (
        <Text variant="caption" muted>
          Kayıtlı tarih: {new Date(opened + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}
        </Text>
      )}
      <Text variant="label">Açıldıktan sonra kaç ay kullanılır?</Text>
      <Text variant="caption" muted style={{ marginTop: -8 }}>
        Ambalajdaki açık kavanoz simgesinde yazar (ör. 12M). Maskara için genellikle 3-6 ay.
      </Text>
      <ChipRow>
        {PAO_OPTIONS.map((m) => (
          <Chip key={m} label={`${m} ay`} selected={(months ?? 12) === m} onPress={() => setMonths(m)} />
        ))}
      </ChipRow>
      <Button title="Kaydet" loading={busy} onPress={() => run(() => onSave({ opened_at: opened, pao_months: months ?? 12 }), setBusy, onClose)} />
    </Sheet>
  );
}

// ---------------------------------------------------------------------
// Yeni liste / listeyi düzenle
// ---------------------------------------------------------------------
const EMOJIS = ['🎂', '🎁', '🏖️', '💄', '🧴', '✨', '🛍️', '💸', '🌸', '❄️'];

export function ListFormModal({
  visible,
  initialName = '',
  initialEmoji = '🎁',
  title,
  onClose,
  onSave,
}: {
  visible: boolean;
  initialName?: string;
  initialEmoji?: string | null;
  title: string;
  onClose: () => void;
  onSave: (name: string, emoji: string) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [name, setName] = useState(initialName);
  const [emoji, setEmoji] = useState(initialEmoji ?? '🎁');
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      onShow={() => {
        setName(initialName);
        setEmoji(initialEmoji ?? '🎁');
      }}
    >
      <Text variant="title">{title}</Text>
      <Input value={name} onChangeText={setName} placeholder="Örn. Doğum günü listem" maxLength={60} autoFocus />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {EMOJIS.map((e) => (
          <Pressable
            key={e}
            onPress={() => setEmoji(e)}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: emoji === e ? colors.primarySoft : colors.cardAlt,
              borderWidth: emoji === e ? 2 : 0,
              borderColor: colors.accent,
            }}
          >
            <Text style={{ fontSize: 22 }}>{e}</Text>
          </Pressable>
        ))}
      </View>
      <Button
        title="Kaydet"
        loading={busy}
        onPress={() => {
          if (!name.trim()) return Alert.alert('Liste adı', 'Listeye bir ad ver.');
          run(() => onSave(name.trim(), emoji), setBusy, onClose);
        }}
      />
    </Sheet>
  );
}
