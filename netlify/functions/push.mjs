// GET  /api/push            -> {publicKey}
// POST /api/push (x-household header) {action:'subscribe',sub,who} | {action:'unsubscribe',endpoint}
import { getStore } from '@netlify/blobs';
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
async function sha(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 40);
}
export default async (req) => {
  if (req.method === 'GET') return json({ publicKey: process.env.VAPID_PUBLIC_KEY || null });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  const code = (req.headers.get('x-household') || '').trim();
  if (code.length < 6 || code.length > 64) return json({ error: 'household code required' }, 400);
  let b; try { b = await req.json(); } catch (e) { return json({ error: 'bad json' }, 400); }
  const store = globalThis.__FM_STORE__ || getStore('family');
  const key = 's-' + await sha(code);
  let subs = (await store.get(key, { type: 'json' })) || [];
  if (b.action === 'subscribe') {
    const s = b.sub;
    if (!s || typeof s.endpoint !== 'string' || !s.keys || !s.keys.p256dh || !s.keys.auth || (b.who !== 'J' && b.who !== 'P')) return json({ error: 'bad subscription' }, 400);
    subs = subs.filter(x => x.endpoint !== s.endpoint);
    subs.push({ endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth }, who: b.who });
    if (subs.length > 20) subs = subs.slice(-20);
  } else if (b.action === 'unsubscribe') {
    subs = subs.filter(x => x.endpoint !== b.endpoint);
  } else return json({ error: 'unknown action' }, 400);
  await store.setJSON(key, subs);
  return json({ ok: true, devices: subs.length });
};
export const config = { path: '/api/push' };
