// Shared household state. One JSON document per household code, stored in Netlify Blobs.
// GET  /api/state?rev=N   -> {rev,state} or {rev,same:true} when nothing changed
// PUT  /api/state         -> body {baseRev,state}; 409 with the current doc if baseRev is stale
import { getStore } from '@netlify/blobs';

const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
async function sha(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 40);
}

export default async (req) => {
  const code = (req.headers.get('x-household') || '').trim();
  if (code.length < 6 || code.length > 64) return json({ error: 'household code must be 6 to 64 characters' }, 400);
  const store = globalThis.__FM_STORE__ || getStore('family');
  const key = 'h-' + await sha(code);
  const cur = await store.get(key, { type: 'json' });
  const doc = cur || { rev: 0, state: null };

  if (req.method === 'GET') {
    const since = Number(new URL(req.url).searchParams.get('rev'));
    return since === doc.rev && cur ? json({ rev: doc.rev, same: true }) : json(doc);
  }
  if (req.method === 'PUT') {
    let b;
    try { b = await req.json(); } catch (e) { return json({ error: 'bad json' }, 400); }
    if (!b || typeof b.state !== 'object' || b.state === null) return json({ error: 'state required' }, 400);
    if (JSON.stringify(b.state).length > 900000) return json({ error: 'too large' }, 413);
    if (b.baseRev !== doc.rev) return json({ conflict: true, ...doc }, 409);
    const next = { rev: doc.rev + 1, state: b.state };
    await store.setJSON(key, next);
    return json({ rev: next.rev });
  }
  return json({ error: 'method not allowed' }, 405);
};
export const config = { path: '/api/state' };
