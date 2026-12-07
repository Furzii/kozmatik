import { supabase } from './supabase';

export type Slot = 'morning' | 'evening';

export interface RoutineStep {
  id: string;
  slot: Slot;
  position: number;
  note: string | null;
  product: {
    id: string;
    name: string;
    image_urls: string[];
    brand: { name: string };
    category: { slug: string; name: string };
  };
}

export interface RoutineData {
  steps: RoutineStep[];
  /** step_id -> işaretli günler (YYYY-MM-DD) */
  checks: Map<string, Set<string>>;
}

function check<T>(res: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

/** Yerel tarihe göre YYYY-MM-DD */
export function localDay(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export async function fetchRoutine(userId: string): Promise<RoutineData> {
  const since = localDay(new Date(Date.now() - 90 * 864e5));
  const [steps, checks] = await Promise.all([
    supabase
      .from('routine_steps')
      .select('id, slot, position, note, product:products(id, name, image_urls, brand:brands(name), category:categories(slug, name))')
      .eq('user_id', userId)
      .order('position'),
    supabase.from('routine_checks').select('step_id, day').eq('user_id', userId).gte('day', since),
  ]);
  const map = new Map<string, Set<string>>();
  for (const c of check(checks) as { step_id: string; day: string }[]) {
    if (!map.has(c.step_id)) map.set(c.step_id, new Set());
    map.get(c.step_id)!.add(c.day);
  }
  return { steps: check(steps) as unknown as RoutineStep[], checks: map };
}

export async function addRoutineStep(userId: string, slot: Slot, productId: string, position: number) {
  const res = await supabase.from('routine_steps').insert({ user_id: userId, slot, product_id: productId, position });
  if (res.error && res.error.code !== '23505') throw new Error(res.error.message);
}

export async function removeRoutineStep(stepId: string) {
  check(await supabase.from('routine_steps').delete().eq('id', stepId));
}

/** Adımların sırasını verilen düzene göre kaydeder */
export async function saveOrder(steps: { id: string }[]) {
  await Promise.all(
    steps.map((s, i) => supabase.from('routine_steps').update({ position: i + 1 }).eq('id', s.id).then(check)),
  );
}

export async function setChecked(stepId: string, userId: string, day: string, done: boolean) {
  if (done) {
    const res = await supabase.from('routine_checks').insert({ step_id: stepId, user_id: userId, day });
    if (res.error && res.error.code !== '23505') throw new Error(res.error.message);
  } else {
    check(await supabase.from('routine_checks').delete().eq('step_id', stepId).eq('day', day));
  }
}

/**
 * Seri: bugünden (bugün henüz bitmediyse dünden) geriye doğru, rutinin tüm adımlarının
 * işaretlendiği art arda gün sayısı.
 */
export function streak(stepIds: string[], checks: Map<string, Set<string>>, today = new Date()): number {
  if (!stepIds.length) return 0;
  const complete = (d: string) => stepIds.every((id) => checks.get(id)?.has(d));
  let n = 0;
  const cursor = new Date(today);
  if (!complete(localDay(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (complete(localDay(cursor)) && n < 365) {
    n++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

/** Cilt bakımında yaygın uygulama sırası (inceden kalına); bilinmeyen kategoriler sona */
const ORDER: Record<string, number> = {
  temizleyici: 1,
  tonik: 2,
  serum: 3,
  'goz-kremi': 4,
  nemlendirici: 5,
  maske: 6,
  'yuz-gunes': 7,
};

export function suggestedOrder<T extends { product: { category: { slug: string } } }>(steps: T[]): T[] {
  return [...steps].sort((a, b) => (ORDER[a.product.category.slug] ?? 50) - (ORDER[b.product.category.slug] ?? 50));
}

export function routineTips(slot: Slot, steps: RoutineStep[]): string[] {
  const slugs = steps.map((s) => s.product.category.slug);
  const tips: string[] = [];
  if (slot === 'morning' && steps.length && !slugs.includes('yuz-gunes')) {
    tips.push('Sabah rutininin son adımı güneş kremi olmalı, bulutlu günlerde bile.');
  }
  if (slot === 'evening' && slugs.includes('yuz-gunes')) {
    tips.push('Akşam güneş kremine gerek yok; yerine nemlendirici kullanabilirsin.');
  }
  if (steps.length && !slugs.includes('temizleyici')) {
    tips.push('Rutine bir temizleyiciyle başlamak sonraki ürünlerin daha iyi emilmesini sağlar.');
  }
  return tips;
}
