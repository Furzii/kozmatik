const tl = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatPrice(value: number | null | undefined) {
  if (value == null) return '—';
  return tl.format(Number(value));
}

/** ml veya gram başına fiyat: "100 ml başına 250,00 ₺" */
export function unitPrice(price: number, size: number | null, unit: string | null) {
  if (!size || !unit || unit === 'adet') return null;
  const base = size >= 50 ? 100 : 10;
  return `${base} ${unit} başına ${formatPrice((Number(price) / Number(size)) * base)}`;
}

export function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'az önce';
  if (diff < 3600) return `${Math.floor(diff / 60)} dk önce`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} saat önce`;
  if (diff < 86400 * 30) return `${Math.floor(diff / 86400)} gün önce`;
  return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
}
