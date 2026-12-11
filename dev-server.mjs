// Local dev server: static files + the same /api/state handler, with an in-memory store.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const mem = new Map();
globalThis.__FM_STORE__ = { get: async k => mem.get(k) ?? null, setJSON: async (k, v) => { mem.set(k, JSON.parse(JSON.stringify(v))); }, list: async ({ prefix }) => ({ blobs: [...mem.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })) }) };
const { default: handler } = await import('./netlify/functions/state.mjs');
const { default: pushHandler } = await import('./netlify/functions/push.mjs');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const root = process.cwd();
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/state' || u.pathname === '/api/push') {
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await new Promise(r => { let d = ''; req.on('data', c => d += c); req.on('end', () => r(d)); });
    const out = await (u.pathname === '/api/push' ? pushHandler : handler)(new Request(u, { method: req.method, headers: req.headers, body }));
    res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(await out.text()); return;
  }
  try {
    const p = normalize(u.pathname === '/' ? '/index.html' : u.pathname);
    if (p.includes('..') || p.startsWith('/node_modules') || p.startsWith('/netlify')) throw 0;
    const data = await readFile(join(root, p));
    res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(data);
  } catch (e) { res.writeHead(404); res.end('not found'); }
}).listen(+process.env.PORT || 8123, () => console.log('http://localhost:' + (process.env.PORT || 8123)));
