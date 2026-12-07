/**
 * Akıllı sepet: istek listesindeki ürünleri en ucuza hangi mağazalardan alacağını hesaplar.
 * Kargo, bir mağazadan kaç ürün alınırsa alınsın o mağaza için bir kez sayılır
 * (o mağazadaki ürünlerin en yüksek kargo ücreti).
 */

export interface CartPrice {
  productId: string;
  storeId: number;
  storeName: string;
  price: number;
  shipping: number;
  url: string;
}

export interface StoreBasket {
  storeId: number;
  storeName: string;
  items: CartPrice[];
  subtotal: number;
  shipping: number;
  total: number;
}

export interface CartPlan {
  baskets: StoreBasket[];
  total: number;
  /** Hiçbir mağazada fiyatı olmayan ürünler */
  missing: string[];
}

export interface SingleStoreOption {
  storeId: number;
  storeName: string;
  covered: number;
  total: number;
}

export interface SmartCartResult {
  best: CartPlan;
  singleStores: SingleStoreOption[];
  /** Tüm ürünleri tek mağazadan almanın en ucuz yolu (yoksa null) */
  bestSingle: SingleStoreOption | null;
}

function planFor(assign: Map<string, CartPrice>, missing: string[]): CartPlan {
  const byStore = new Map<number, StoreBasket>();
  for (const p of assign.values()) {
    const b =
      byStore.get(p.storeId) ??
      { storeId: p.storeId, storeName: p.storeName, items: [], subtotal: 0, shipping: 0, total: 0 };
    b.items.push(p);
    b.subtotal += p.price;
    b.shipping = Math.max(b.shipping, p.shipping);
    byStore.set(p.storeId, b);
  }
  const baskets = [...byStore.values()].map((b) => ({ ...b, total: round(b.subtotal + b.shipping) }));
  baskets.sort((a, b) => b.items.length - a.items.length || a.total - b.total);
  return { baskets, total: round(baskets.reduce((s, b) => s + b.total, 0)), missing };
}

const round = (n: number) => Math.round(n * 100) / 100;

export function computeSmartCart(productIds: string[], prices: CartPrice[]): SmartCartResult {
  const byProduct = new Map<string, CartPrice[]>();
  for (const p of prices) {
    if (!productIds.includes(p.productId)) continue;
    const list = byProduct.get(p.productId) ?? [];
    list.push(p);
    byProduct.set(p.productId, list);
  }
  const missing = productIds.filter((id) => !byProduct.has(id));

  // 1) Her ürünü tek başına en ucuz olduğu yerden al
  const assign = new Map<string, CartPrice>();
  for (const [id, list] of byProduct) {
    assign.set(id, [...list].sort((a, b) => a.price + a.shipping - (b.price + b.shipping))[0]);
  }

  // 2) Yerel iyileştirme: bir ürünü zaten kullanılan başka bir mağazaya taşımak
  //    (kargoyu ortaklaştırarak) toplamı düşürüyorsa taşı.
  let improved = true;
  let guard = 0;
  while (improved && guard++ < 50) {
    improved = false;
    const current = planFor(assign, missing).total;
    for (const [id, list] of byProduct) {
      for (const alt of list) {
        if (alt.storeId === assign.get(id)!.storeId) continue;
        const prev = assign.get(id)!;
        assign.set(id, alt);
        if (planFor(assign, missing).total + 0.001 < current) {
          improved = true;
          break;
        }
        assign.set(id, prev);
      }
      if (improved) break;
    }
  }

  // 3) Tek mağaza seçenekleri
  const stores = new Map<number, SingleStoreOption & { shipping: number }>();
  for (const list of byProduct.values()) {
    for (const p of list) {
      const s = stores.get(p.storeId) ?? { storeId: p.storeId, storeName: p.storeName, covered: 0, total: 0, shipping: 0 };
      s.covered += 1;
      s.total += p.price;
      s.shipping = Math.max(s.shipping, p.shipping);
      stores.set(p.storeId, s);
    }
  }
  const singleStores = [...stores.values()]
    .map(({ shipping, ...s }) => ({ ...s, total: round(s.total + shipping) }))
    .sort((a, b) => b.covered - a.covered || a.total - b.total);
  const all = byProduct.size;
  const bestSingle = all > 0 ? singleStores.find((s) => s.covered === all) ?? null : null;

  return { best: planFor(assign, missing), singleStores, bestSingle };
}
