import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchDefaultListProductIds, fetchMyAllergenIds, fetchMyProfile, toggleDefaultList, type DefaultListKind } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { unregisterPush } from '@/lib/push';
import type { Profile } from '@/lib/types';

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  allergenIds: number[];
  wishlistIds: Set<string>;
  favoriteIds: Set<string>;
  bagIds: Set<string>;
  loading: boolean;
  refresh: () => Promise<void>;
  toggleList: (productId: string, kind: DefaultListKind) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [allergenIds, setAllergenIds] = useState<number[]>([]);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [bagIds, setBagIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const loadUserData = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null);
      setAllergenIds([]);
      setWishlistIds(new Set());
      setFavoriteIds(new Set());
      setBagIds(new Set());
      return;
    }
    const uid = s.user.id;
    const [p, a, w, f, b] = await Promise.all([
      fetchMyProfile(uid),
      fetchMyAllergenIds(uid),
      fetchDefaultListProductIds(uid, 'wishlist'),
      fetchDefaultListProductIds(uid, 'favorites'),
      fetchDefaultListProductIds(uid, 'bag'),
    ]);
    setProfile(p);
    setAllergenIds(a);
    setWishlistIds(new Set(w));
    setFavoriteIds(new Set(f));
    setBagIds(new Set(b));
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      try {
        await loadUserData(data.session);
      } finally {
        if (mounted) setLoading(false);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      // Token yenilemelerinde verileri tekrar çekmeye gerek yok
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        // Supabase, bu callback içinde başka bir Supabase çağrısını beklemeyi önermez.
        setTimeout(() => {
          loadUserData(s).catch(() => undefined);
        }, 0);
      }
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadUserData]);

  const refresh = useCallback(() => loadUserData(session), [loadUserData, session]);

  const toggleList = useCallback(async (productId: string, kind: DefaultListKind) => {
    const setter = kind === 'wishlist' ? setWishlistIds : kind === 'favorites' ? setFavoriteIds : setBagIds;
    // İyimser güncelleme: kalp hemen dolsun, hata olursa geri al
    let wasIn = false;
    setter((prev) => {
      const next = new Set(prev);
      wasIn = next.has(productId);
      if (wasIn) next.delete(productId);
      else next.add(productId);
      return next;
    });
    try {
      await toggleDefaultList(productId, kind);
    } catch (e) {
      setter((prev) => {
        const next = new Set(prev);
        if (wasIn) next.add(productId);
        else next.delete(productId);
        return next;
      });
      throw e;
    }
  }, []);

  const signOut = useCallback(async () => {
    await unregisterPush().catch(() => undefined);
    await supabase.auth.signOut();
  }, []);

  const value = useMemo(
    () => ({ session, profile, allergenIds, wishlistIds, favoriteIds, bagIds, loading, refresh, toggleList, signOut }),
    [session, profile, allergenIds, wishlistIds, favoriteIds, bagIds, loading, refresh, toggleList, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth, AuthProvider içinde kullanılmalı');
  return ctx;
}
