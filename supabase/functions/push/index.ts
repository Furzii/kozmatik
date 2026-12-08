// Yeni bir uygulama içi bildirim eklendiğinde veritabanı tetikleyicisi bu fonksiyonu çağırır.
// Bildirimi okur, kullanıcının iPhone'larına Apple (APNs) üzerinden anlık bildirim gönderir.
// Çağıran yalnızca bildirim numarasını yollar; her bildirim en fazla bir kez gönderilir
// (pushed_at), 10 dakikadan eski bildirimler gönderilmez.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const TEAM_ID = '7LG68WYWWS';
const KEY_ID = Deno.env.get('APNS_KEY_ID') ?? '5TSGN5SSS6';
const TOPIC = 'com.furzii.kozmatik';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf instanceof Uint8Array ? buf : new Uint8Array(buf))))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

let cached: { jwt: string; at: number } | null = null;
async function apnsJwt(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && now - cached.at < 40 * 60) return cached.jwt;
  const pem = Deno.env.get('APNS_KEY_P8');
  if (!pem) throw new Error('APNS_KEY_P8 tanımlı değil');
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = new TextEncoder();
  const head = b64url(enc.encode(JSON.stringify({ alg: 'ES256', kid: KEY_ID })));
  const body = b64url(enc.encode(JSON.stringify({ iss: TEAM_ID, iat: now })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`));
  cached = { jwt: `${head}.${body}.${b64url(sig)}`, at: now };
  return cached.jwt;
}

async function sendOne(token: string, payload: unknown, host: string) {
  const res = await fetch(`https://${host}/3/device/${token}`, {
    method: 'POST',
    headers: {
      authorization: `bearer ${await apnsJwt()}`,
      'apns-topic': TOPIC,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'content-type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const text = res.ok ? '' : await res.text();
  return { status: res.status, reason: text ? (JSON.parse(text).reason as string) : '' };
}

function message(n: { type: string; body: string }, actor: string | null, product: string | null) {
  const who = actor ?? 'Biri';
  switch (n.type) {
    case 'like':
      return { title: 'Yeni beğeni 💗', body: `${who} paylaşımını beğendi.` };
    case 'comment':
      return { title: 'Yeni yorum', body: `${who}: ${n.body}` };
    case 'follow':
      return { title: 'Yeni takipçi', body: `${who} seni takip etmeye başladı.` };
    case 'answer':
      return { title: 'Sorun cevaplandı', body: `${who}${product ? ` (${product})` : ''}: ${n.body}` };
    case 'price_target':
      return { title: 'Hedef fiyat yakalandı 🎯', body: n.body };
    case 'price_drop':
      return { title: 'Fiyat düştü 🏷️', body: n.body };
    default:
      return { title: 'Kozmatik', body: n.body };
  }
}

Deno.serve(async (req) => {
  try {
    const { id } = await req.json();
    if (!Number.isInteger(id)) return new Response('bad request', { status: 400 });

    // Önce işaretle: aynı bildirim iki kez gönderilmesin
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: n } = await db
      .from('notifications')
      .update({ pushed_at: new Date().toISOString() })
      .eq('id', id)
      .is('pushed_at', null)
      .gte('created_at', since)
      .select('id, user_id, type, actor_id, post_id, product_id, body')
      .maybeSingle();
    if (!n) return new Response('skip');

    const [{ data: tokens }, actor, product, unread] = await Promise.all([
      db.from('push_tokens').select('token').eq('user_id', n.user_id),
      n.actor_id ? db.from('profiles').select('display_name').eq('id', n.actor_id).maybeSingle() : Promise.resolve({ data: null }),
      n.product_id ? db.from('products').select('name').eq('id', n.product_id).maybeSingle() : Promise.resolve({ data: null }),
      db.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', n.user_id).is('read_at', null),
    ]);
    if (!tokens?.length) return new Response('no tokens');

    const url = n.post_id ? `/post/${n.post_id}` : n.product_id ? `/product/${n.product_id}` : n.type === 'follow' && n.actor_id ? `/user/${n.actor_id}` : '/notifications';
    const { title, body } = message(n, actor.data?.display_name ?? null, product.data?.name ?? null);
    const payload = {
      aps: { alert: { title, body: body.slice(0, 180) }, sound: 'default', badge: unread.count ?? undefined },
      url,
      body: { url }, // expo-notifications bu anahtarı "data" olarak okur
    };

    const results = await Promise.all(
      tokens.map(async ({ token }) => {
        // Kurulum linkinden yüklenen uygulama "production" ortamını kullanır; olmazsa geliştirme ortamını dene
        let r = await sendOne(token, payload, 'api.push.apple.com');
        if (r.reason === 'BadDeviceToken') r = await sendOne(token, payload, 'api.sandbox.push.apple.com');
        if (r.status === 410 || r.reason === 'BadDeviceToken' || r.reason === 'Unregistered') {
          await db.from('push_tokens').delete().eq('token', token);
        }
        return r;
      }),
    );
    return Response.json({ sent: results.filter((r) => r.status === 200).length, results });
  } catch (e) {
    console.error(e);
    return new Response(String((e as Error).message), { status: 500 });
  }
});
