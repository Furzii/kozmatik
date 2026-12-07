/** Supabase kimlik doğrulama hatalarını Türkçeleştirir. */
export function translateAuthError(message: string) {
  if (message.includes('Invalid login credentials')) return 'E-posta veya şifre hatalı.';
  if (message.includes('Email not confirmed')) return 'E-posta adresini henüz doğrulamadın. Gelen kutunu kontrol et.';
  if (message.includes('User already registered')) return 'Bu e-posta ile zaten bir hesap var.';
  if (message.includes('Password should be')) return 'Şifre en az 8 karakter olmalı.';
  if (message.toLowerCase().includes('rate limit')) return 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.';
  return message;
}
