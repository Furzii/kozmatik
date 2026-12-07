import { useSyncExternalStore } from 'react';

/** Karşılaştırma sepeti: en fazla 3 ürün, uygulama açık kaldığı sürece hatırlanır */
export const MAX_COMPARE = 3;

let ids: string[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const compareStore = {
  get: () => ids,
  /** true: eklendi, false: çıkarıldı. Doluysa en eski ürün çıkar. */
  toggle(id: string): boolean {
    if (ids.includes(id)) {
      ids = ids.filter((x) => x !== id);
      emit();
      return false;
    }
    ids = [...ids, id].slice(-MAX_COMPARE);
    emit();
    return true;
  },
  remove(id: string) {
    ids = ids.filter((x) => x !== id);
    emit();
  },
  clear() {
    ids = [];
    emit();
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export function useCompareIds() {
  return useSyncExternalStore(compareStore.subscribe, compareStore.get, compareStore.get);
}
