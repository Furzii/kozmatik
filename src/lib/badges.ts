/** Kullanıcı rozetleri: profil sayılarından hesaplanır (sunucuda ayrıca saklanmaz) */
export interface BadgeInput {
  expert_title: string | null;
  reviews: number;
  helpful: number;
  review_photos: number;
  followers: number;
  posts: number;
  answers: number;
  member_since?: string;
}

export interface Badge {
  key: string;
  label: string;
  icon: 'shield-checkmark' | 'create' | 'ribbon' | 'thumbs-up' | 'camera' | 'heart' | 'flame' | 'chatbubbles' | 'images' | 'sparkles';
  hint: string;
  special?: boolean;
}

export function badgesFor(u: BadgeInput, now = new Date()): Badge[] {
  const b: Badge[] = [];
  if (u.expert_title) b.push({ key: 'expert', label: u.expert_title, icon: 'shield-checkmark', hint: 'Kozmatik tarafından doğrulanmış uzman', special: true });
  if (u.reviews >= 20) b.push({ key: 'rev3', label: 'Uzman yorumcu', icon: 'ribbon', hint: '20+ ürün yorumu' });
  else if (u.reviews >= 5) b.push({ key: 'rev2', label: 'Yorumcu', icon: 'create', hint: '5+ ürün yorumu' });
  else if (u.reviews >= 1) b.push({ key: 'rev1', label: 'İlk yorum', icon: 'create', hint: 'İlk ürün yorumunu yazdı' });
  if (u.helpful >= 50) b.push({ key: 'help2', label: 'Güvenilir kaynak', icon: 'thumbs-up', hint: 'Yorumları 50+ kez faydalı bulundu' });
  else if (u.helpful >= 10) b.push({ key: 'help1', label: 'Faydalı', icon: 'thumbs-up', hint: 'Yorumları 10+ kez faydalı bulundu' });
  if (u.review_photos >= 3) b.push({ key: 'photo', label: 'Fotoğrafçı', icon: 'camera', hint: '3+ fotoğraflı yorum' });
  if (u.answers >= 5) b.push({ key: 'answer', label: 'Yardımsever', icon: 'chatbubbles', hint: '5+ soruya cevap verdi' });
  if (u.posts >= 10) b.push({ key: 'post', label: 'İlham veren', icon: 'images', hint: '10+ paylaşım' });
  if (u.followers >= 100) b.push({ key: 'fol2', label: 'Popüler', icon: 'flame', hint: '100+ takipçi' });
  else if (u.followers >= 10) b.push({ key: 'fol1', label: 'Sevilen', icon: 'heart', hint: '10+ takipçi' });
  if (u.member_since && now.getTime() - new Date(u.member_since).getTime() < 30 * 864e5) {
    b.push({ key: 'new', label: 'Yeni üye', icon: 'sparkles', hint: 'Kozmatik\'e yeni katıldı' });
  }
  return b;
}
