// Mağaza sitelerinden ürün ve fiyat çekme. Zamanlayıcı (pg_cron) her 2 dakikada bir çağırır.
// Her çalışmada: gerekirse ürün haritasını (sitemap) yeniler, sonra sırası gelen birkaç ürün sayfasını
// yavaşça okur; ürünü barkodla eşleştirir ya da oluşturur, fiyatı günceller.
// Fiyat değişimi, fiyat geçmişi ve indirim bildirimleri veritabanı tetikleyicileriyle kendiliğinden işler.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

const UA = 'Mozilla/5.0 (compatible; KozmatikBot/0.1; +https://kozmatik.vercel.app)';
const BATCH = 20; // her çalışmada okunacak sayfa
const DELAY_MS = 1500; // iki sayfa arası bekleme
const MIN_GAP_S = 100; // iki çalışma arası en az süre (aşırı yüklenmeyi önler)
const SITEMAP_EVERY_H = 24;

interface StoreDef {
  sitemap: string;
  productUrl: RegExp;
}
const STORES: Record<string, StoreDef> = {
  gratis: { sitemap: 'https://www.gratis.com/sitemap/Product-tr-TRY.xml', productUrl: /^https:\/\/www\.gratis\.com\/[^/]+\/[^/]+-p-\d+$/ },
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- kategori eşleme
// Mağazanın kategori yolu ("makyaj > dudak makyajı > kalem ruj") bizim kategori koduna çevrilir.
// Kadın kozmetiği dışındaki bölümler (erkek, bebek, ev, gıda...) atlanır.
const SKIP = /erkek|bebek|çocuk|ev yaşam|ev & yaşam|temizlik|deterjan|süpermarket|atıştırmalık|içecek|evcil|kedi|köpek|oyuncak|kırtasiye|elektronik|tıraş|sakal|moda & aksesuar|çorap|kağıt|toka|bijuteri|çanta/;
const RULES: [RegExp, string][] = [
  [/fırça|sünger|aplikatör|puf/, 'firca-sunger'],
  [/kalıcı oje|jel oje/, 'kalici-oje'],
  [/oje/, 'oje'],
  [/tırnak/, 'tirnak-bakimi'],
  [/ruj|dudak/, 'ruj'],
  [/fondöten|bb krem|cc krem/, 'fondoten'],
  [/kapatıcı/, 'kapatici'],
  [/maskara|rimel/, 'maskara'],
  [/eyeliner|göz kalemi|dipliner/, 'eyeliner'],
  [/göz farı|far paleti|\bfar\b/, 'far'],
  [/allık|bronzer|aydınlatıcı|kontür|highlighter/, 'allik'],
  [/kaş/, 'kas'],
  [/güneş.*vücut|vücut.*güneş/, 'vucut-gunes'],
  [/güneş/, 'yuz-gunes'],
  [/vücut spreyi|body mist/, 'body-mist'],
  [/deodorant|roll-on|roll on/, 'deodorant'],
  [/parfüm|edp|edt|kolonya/, 'kadin-parfum'],
  [/şampuan/, 'sampuan'],
  [/saç kremi/, 'sac-kremi'],
  [/saç maskesi/, 'sac-maskesi'],
  [/saç boya|boya/, 'sac-boyasi'],
  [/şekillendir|wax|jöle|saç spreyi|saç köpüğü/, 'sekillendirici'],
  [/saç kurutma|düzleştirici|maşa|saç cihaz/, 'sac-cihazlari'],
  [/cilt bakım cihaz|yüz temizleme cihaz/, 'cilt-cihazlari'],
  [/duş jeli|banyo/, 'dus-jeli'],
  [/vücut losyon|vücut krem|vücut yağı/, 'vucut-losyonu'],
  [/el krem|ayak/, 'el-ayak'],
  [/ağda/, 'agda'],
  [/tüy dökücü/, 'tuy-dokucu'],
  [/epilasyon|epilatör/, 'epilasyon'],
  [/hijyenik ped|\bped\b|günlük ped/, 'ped'],
  [/tampon/, 'tampon'],
  [/menstrual|regl kabı/, 'menstrual-cup'],
  [/genital|intim/, 'intim-bakim'],
  [/göz çevresi|göz krem/, 'goz-kremi'],
  [/makyaj temizle|misel|temizleme|yüz yıkama|peeling/, 'temizleyici'],
  [/tonik/, 'tonik'],
  [/serum|ampul/, 'serum'],
  [/maske/, 'maske'],
  [/nemlendirici|yüz krem|cilt krem/, 'nemlendirici'],
  [/hediye set|kofre/, 'hediye-setleri'],
  [/takviye|vitamin|kolajen/, 'takviye'],
  [/dermokozmetik/, 'dermokozmetik'],
  [/makyaj/, 'makyaj'],
  [/cilt bakım|yüz bakım/, 'cilt-bakimi'],
  [/saç/, 'sac'],
  [/vücut/, 'vucut-bakimi'],
  [/kişisel bakım|hijyen/, 'kisisel-hijyen'],
];

function mapCategory(path: string): string | null {
  const p = path.toLocaleLowerCase('tr-TR');
  if (SKIP.test(p)) return null;
  for (const [re, slug] of RULES) if (re.test(p)) return slug;
  return null;
}

// ---------------------------------------------------------------- sayfa ayrıştırma
/** Next.js sayfalarında veri "self.__next_f.push([1,"..."])" dizgilerinde kaçışlı durur; hepsini çözüp birleştir */
function decodedText(html: string): string {
  let out = '';
  const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      out += JSON.parse(`"${m[1]}"`);
    } catch {
      /* bozuk parça */
    }
  }
  return html + '\n' + out;
}

/** Metin içinde "@type":"<type>" geçen JSON nesnesini bul ve çöz */
function findJsonLd(text: string, type: string): Record<string, any> | null {
  const marker = `"@type":"${type}"`;
  let at = text.indexOf(marker);
  while (at >= 0) {
    for (let start = text.lastIndexOf('{', at); start >= 0 && at - start < 3000; start = text.lastIndexOf('{', start - 1)) {
      const obj = balanced(text, start);
      if (obj) {
        try {
          const v = JSON.parse(obj);
          if (v && v['@type'] === type) return v;
        } catch {
          /* devam */
        }
      }
    }
    at = text.indexOf(marker, at + marker.length);
  }
  return null;
}

function balanced(s: string, start: number): string | null {
  let depth = 0;
  let inStr = false;
  for (let i = start; i < s.length && i - start < 60000; i++) {
    const c = s[i];
    if (inStr) {
      if (c === '\\') i++;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return null;
}

const stripHtml = (s: string) =>
  s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

function parseSize(name: string): { value: number; unit: string } | null {
  const m = name.match(/(\d+(?:[.,]\d+)?)\s*(ml|gr|g|l|adet|lt)\b/i);
  if (!m) return null;
  const unit = m[2].toLowerCase().replace('gr', 'g').replace('lt', 'l');
  return { value: Number(m[1].replace(',', '.')), unit };
}

const slugify = (s: string) =>
  s
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    .slice(0, 80);

interface Parsed {
  name: string;
  brand: string;
  price: number; // gösterilecek fiyat (üye fiyatı varsa o)
  regularPrice: number | null; // üye fiyatı varsa normal fiyat
  priceNote: string | null;
  inStock: boolean;
  barcode: string | null;
  image: string | null;
  description: string;
  path: string;
}

function parsePage(html: string, url: string): Parsed | string {
  const text = decodedText(html);
  const p = findJsonLd(text, 'Product');
  if (!p) return 'skip:urun-verisi-yok';
  const offer = Array.isArray(p.offers) ? p.offers[0] : p.offers;
  const price = Number(offer?.price);
  if (!p.name || !Number.isFinite(price) || price <= 0) return 'skip:fiyat-yok';
  const crumbs = findJsonLd(text, 'BreadcrumbList');
  const crumbNames: string[] = Array.isArray(crumbs?.itemListElement)
    ? crumbs!.itemListElement.map((e: any) => e?.name ?? e?.item?.name).filter(Boolean)
    : [];
  const segment = new URL(url).pathname.split('/')[1]?.replace(/-/g, ' ') ?? '';
  const barcode = text.match(/Ürün Barkodu<\/td><td[^>]*>\s*(\d{8,14})\s*</)?.[1] ?? (typeof p.gtin13 === 'string' ? p.gtin13 : null);
  // Gratis Gold&Platinum üye fiyatı: "Gold&amp;Platinum Özel Fiyat</p><h2 ...>105,00 TL</h2>"
  const memberRaw = text.match(/Gold&(?:amp;)?Platinum Özel Fiyat<\/p>\s*<h2[^>]*>\s*([\d.]+,\d{2})\s*TL/)?.[1];
  const member = memberRaw ? Number(memberRaw.replace(/\./g, '').replace(',', '.')) : NaN;
  const hasMember = Number.isFinite(member) && member > 0 && member < price;
  const ogImage = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/)?.[1] ?? null;
  const image = (Array.isArray(p.image) ? p.image[0] : p.image) || ogImage;
  return {
    name: String(p.name).trim(),
    brand: String(p.brand?.name ?? p.brand ?? '').trim(),
    price: hasMember ? member : price,
    regularPrice: hasMember ? price : null,
    priceNote: hasMember ? 'Gold&Platinum üye fiyatı' : null,
    inStock: !offer?.availability || /InStock|LimitedAvailability/.test(offer.availability),
    barcode,
    image: typeof image === 'string' ? image : null,
    description: typeof p.description === 'string' ? stripHtml(p.description).slice(0, 2000) : '',
    path: [...crumbNames, segment].join(' > '),
  };
}

// ---------------------------------------------------------------- veritabanı
const brandCache = new Map<string, number>();
async function brandId(name: string): Promise<number> {
  const key = name.toLocaleLowerCase('tr-TR');
  if (brandCache.has(key)) return brandCache.get(key)!;
  const { data: found } = await db.from('brands').select('id').ilike('name', name.replace(/[%_]/g, '\\$&')).limit(1).maybeSingle();
  let id = found?.id as number | undefined;
  if (!id) {
    const base = slugify(name) || 'marka';
    const { data: made, error } = await db.from('brands').insert({ name, slug: base }).select('id').single();
    if (error) {
      const { data: again } = await db.from('brands').insert({ name, slug: `${base}-${Date.now() % 100000}` }).select('id').single();
      id = again?.id;
    } else id = made.id;
  }
  if (!id) throw new Error(`marka oluşturulamadı: ${name}`);
  brandCache.set(key, id);
  return id;
}

let categoryIds: Map<string, number> | null = null;
async function categoryId(slug: string): Promise<number | null> {
  if (!categoryIds) {
    const { data } = await db.from('categories').select('id, slug');
    categoryIds = new Map((data ?? []).map((c) => [c.slug, c.id]));
  }
  return categoryIds.get(slug) ?? null;
}

async function upsertProduct(storeId: number, listing: { id: number; url: string; product_id: string | null }, d: Parsed): Promise<string> {
  const catSlug = mapCategory(d.path + ' > ' + d.name);
  if (!catSlug) {
    // Kurallar değiştiyse daha önce eklenmiş ama artık kapsam dışı olan ürünü gizle
    if (listing.product_id) await db.from('products').update({ is_active: false }).eq('id', listing.product_id).eq('source', 'crawl');
    return `skip:kategori(${d.path.slice(0, 60)})`;
  }
  const cat = await categoryId(catSlug);
  if (!cat || !d.brand) return 'skip:marka-ya-da-kategori-yok';

  let productId = listing.product_id;
  if (!productId && d.barcode) {
    const { data } = await db.from('products').select('id').eq('barcode', d.barcode).maybeSingle();
    productId = data?.id ?? null;
  }
  if (!productId) {
    const size = parseSize(d.name);
    const slug = `${slugify(d.name)}-${listing.id}`;
    const { data, error } = await db
      .from('products')
      .insert({
        brand_id: await brandId(d.brand),
        category_id: cat,
        name: d.name,
        slug,
        description: d.description,
        barcode: d.barcode,
        size_value: size?.value ?? null,
        size_unit: size?.unit ?? null,
        image_urls: d.image ? [d.image] : [],
        source: 'crawl',
      })
      .select('id')
      .single();
    if (error) return `error:urun(${error.message.slice(0, 80)})`;
    productId = data.id;
  } else {
    // Mevcut üründe eksik görsel varsa tamamla
    const { data: cur } = await db.from('products').select('image_urls, description, source, category_id, is_active').eq('id', productId).single();
    const patch: Record<string, unknown> = {};
    // Mağazadan gelen ürünlerde kategori ve görünürlük her okumada güncellenir
    if (cur?.source === 'crawl' && cur.category_id !== cat) patch.category_id = cat;
    if (cur?.source === 'crawl' && !cur.is_active) patch.is_active = true;
    if (cur && !cur.image_urls?.length && d.image) patch.image_urls = [d.image];
    if (cur && !cur.description && d.description) patch.description = d.description;
    if (Object.keys(patch).length) await db.from('products').update(patch).eq('id', productId);
  }

  const { error: pe } = await db
    .from('product_prices')
    .upsert(
      { product_id: productId, store_id: storeId, price: d.price, regular_price: d.regularPrice, price_note: d.priceNote, shipping_fee: 0, url: listing.url, in_stock: d.inStock, updated_at: new Date().toISOString() },
      { onConflict: 'product_id,store_id' },
    );
  if (pe) return `error:fiyat(${pe.message.slice(0, 80)})`;
  await db.from('store_listings').update({ product_id: productId }).eq('id', listing.id);
  return 'ok';
}

async function refreshSitemap(storeId: number, def: StoreDef): Promise<number> {
  const res = await fetch(def.sitemap, { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`sitemap ${res.status}`);
  const xml = await res.text();
  const urls = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&')).filter((u) => def.productUrl.test(u));
  let added = 0;
  for (let i = 0; i < urls.length; i += 500) {
    const chunk = urls.slice(i, i + 500).map((url) => ({ store_id: storeId, url }));
    const { count } = await db.from('store_listings').upsert(chunk, { onConflict: 'url', ignoreDuplicates: true, count: 'exact' });
    added += count ?? 0;
  }
  return urls.length;
}

Deno.serve(async (req) => {
  const started = Date.now();
  try {
    const { store, urls: testUrls } = await req.json();
    const def = STORES[store];
    if (!def) return new Response('unknown store', { status: 400 });
    const { data: st } = await db.from('stores').select('id').eq('slug', store).single();
    const storeId = st!.id as number;

    // Aynı anda ya da çok sık çalışmayı engelle
    const gapIso = new Date(Date.now() - MIN_GAP_S * 1000).toISOString();
    const { data: claim } = await db
      .from('crawl_state')
      .update({ last_run_at: new Date().toISOString() })
      .eq('store_id', storeId)
      .eq('enabled', true)
      .or(`last_run_at.is.null,last_run_at.lt.${gapIso}`)
      .select('sitemap_fetched_at')
      .maybeSingle();
    if (!claim) return Response.json({ skipped: 'too-soon-or-disabled' });

    const summary: Record<string, unknown> = {};
    const stale = !claim.sitemap_fetched_at || Date.now() - new Date(claim.sitemap_fetched_at).getTime() > SITEMAP_EVERY_H * 3600e3;
    if (stale && !testUrls) {
      summary.sitemap = await refreshSitemap(storeId, def);
      await db.from('crawl_state').update({ sitemap_fetched_at: new Date().toISOString() }).eq('store_id', storeId);
    }

    let listings: { id: number; url: string; product_id: string | null }[];
    if (Array.isArray(testUrls)) {
      const rows = testUrls.filter((u: string) => def.productUrl.test(u)).map((url: string) => ({ store_id: storeId, url }));
      await db.from('store_listings').upsert(rows, { onConflict: 'url', ignoreDuplicates: true });
      const { data } = await db.from('store_listings').select('id, url, product_id').in('url', testUrls);
      listings = data ?? [];
    } else {
      const { data } = await db
        .from('store_listings')
        .select('id, url, product_id')
        .eq('store_id', storeId)
        .lt('fail_count', 5)
        .order('last_crawled_at', { ascending: true, nullsFirst: true })
        .limit(BATCH);
      listings = data ?? [];
    }

    const results: Record<string, number> = {};
    const samples: string[] = [];
    for (const [i, l] of listings.entries()) {
      if (i > 0) await sleep(DELAY_MS);
      if (Date.now() - started > 110_000) break;
      let status: string;
      try {
        const res = await fetch(l.url, { headers: { 'user-agent': UA, 'accept-language': 'tr-TR' } });
        if (res.status === 404 || res.status === 410) status = 'skip:sayfa-yok';
        else if (res.status === 429 || res.status === 403) {
          status = `error:http-${res.status}`;
          await db.from('store_listings').update({ last_crawled_at: new Date().toISOString(), last_status: status }).eq('id', l.id);
          results[status] = (results[status] ?? 0) + 1;
          break; // site yavaşlamamızı istiyor: bu turu bitir
        } else if (!res.ok) status = `error:http-${res.status}`;
        else {
          const parsed = parsePage(await res.text(), l.url);
          status = typeof parsed === 'string' ? parsed : await upsertProduct(storeId, l, parsed);
        }
      } catch (e) {
        status = `error:${String((e as Error).message).slice(0, 80)}`;
      }
      const failed = status.startsWith('error');
      await db
        .from('store_listings')
        .update({ last_crawled_at: new Date().toISOString(), last_status: status, ...(failed ? {} : { fail_count: 0 }) })
        .eq('id', l.id);
      if (failed) await db.rpc('crawl_bump_fail', { p_id: l.id });
      const key = status.split('(')[0];
      results[key] = (results[key] ?? 0) + 1;
      if (samples.length < 5 && !status.startsWith('ok')) samples.push(`${status} ${l.url}`);
    }
    summary.results = results;
    summary.samples = samples;
    summary.ms = Date.now() - started;
    await db.from('crawl_state').update({ last_summary: summary }).eq('store_id', storeId);
    return Response.json(summary);
  } catch (e) {
    console.error(e);
    return new Response(String((e as Error).message), { status: 500 });
  }
});
