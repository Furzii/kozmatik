import * as Notifications from 'expo-notifications';
import { supabase } from './supabase';

export type InboxType = 'like' | 'comment' | 'follow' | 'price_target' | 'price_drop' | 'answer';

export interface InboxItem {
  id: number;
  type: InboxType;
  body: string;
  created_at: string;
  read_at: string | null;
  post_id: string | null;
  product_id: string | null;
  actor: { id: string; display_name: string } | null;
  post_photo: string | null;
  product_image: string | null;
}

export async function fetchInbox(): Promise<InboxItem[]> {
  const { data, error } = await supabase.rpc('get_notifications', { p_limit: 60 });
  if (error) throw new Error(error.message);
  return (data ?? []) as InboxItem[];
}

export async function unreadCount(): Promise<number> {
  const { count, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
  if (error) return 0;
  return count ?? 0;
}

export async function markAllRead() {
  await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
  Notifications.setBadgeCountAsync(0).catch(() => undefined);
}

export function inboxText(n: InboxItem): string {
  const who = n.actor?.display_name ?? 'Biri';
  switch (n.type) {
    case 'like':
      return `${who} paylaşımını beğendi.`;
    case 'comment':
      return `${who} paylaşımına yorum yaptı: "${n.body}"`;
    case 'follow':
      return `${who} seni takip etmeye başladı.`;
    case 'answer':
      return `${who} sorunu cevapladı: "${n.body}"`;
    default:
      return n.body;
  }
}
