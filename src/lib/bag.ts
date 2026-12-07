/** Çantam: açılmış ürünlerin kullanım ömrü (PAO, "açıldıktan sonra X ay") hesapları */

export const DEFAULT_PAO = 12;
export const PAO_OPTIONS = [3, 6, 12, 18, 24, 36];

export const OPENED_OPTIONS: { label: string; daysAgo: number }[] = [
  { label: 'Bugün', daysAgo: 0 },
  { label: '1 hafta önce', daysAgo: 7 },
  { label: '1 ay önce', daysAgo: 30 },
  { label: '3 ay önce', daysAgo: 91 },
  { label: '6 ay önce', daysAgo: 182 },
  { label: '1 yıl önce', daysAgo: 365 },
];

export type ExpiryStatus = 'ok' | 'soon' | 'expired' | 'unknown';

export interface ExpiryInfo {
  status: ExpiryStatus;
  daysLeft: number | null;
  expiresAt: Date | null;
}

export function isoDaysAgo(days: number, now = new Date()) {
  const d = new Date(now.getTime() - days * 864e5);
  return d.toISOString().slice(0, 10);
}

export function expiryInfo(openedAt: string | null, paoMonths: number | null, now = new Date()): ExpiryInfo {
  if (!openedAt) return { status: 'unknown', daysLeft: null, expiresAt: null };
  const [y, m, d] = openedAt.split('-').map(Number);
  const months = paoMonths ?? DEFAULT_PAO;
  // Ay sonu taşmasını önle: 31 Ocak + 1 ay = 28/29 Şubat
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = Math.round((target.getTime() - today) / 864e5);
  return { status: daysLeft < 0 ? 'expired' : daysLeft <= 30 ? 'soon' : 'ok', daysLeft, expiresAt: target };
}

export function expiryLabel(info: ExpiryInfo) {
  if (info.status === 'unknown') return 'Açılış tarihini ekle';
  if (info.status === 'expired') return `Süresi ${-info.daysLeft!} gün önce doldu`;
  if (info.daysLeft === 0) return 'Son kullanma günü bugün';
  if (info.status === 'soon') return `${info.daysLeft} gün kaldı`;
  return `${info.expiresAt!.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })} tarihine kadar`;
}
