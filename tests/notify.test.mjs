// node tests/notify.test.mjs  (no browser needed)
import assert from 'node:assert/strict';
import { dueEvents, runNotify } from '../netlify/lib/notify-core.mjs';
const mem = new Map();
const store = { get: async k => mem.get(k) ?? null, setJSON: async (k, v) => { mem.set(k, JSON.parse(JSON.stringify(v))); }, list: async ({ prefix }) => ({ blobs: [...mem.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })) }) };
const now = 1_800_000_000_000, min = 60000;
const state = {
  timers: [
    { id: 't1', title: 'Leave for dinner', start: now - 50 * min, end: now + 10 * min + 20000, endLabel: 'Out the door', cps: [{ min: 10, label: 'Shoes on' }, { min: 30, label: 'Get dressed' }], dismissed: false },
    { id: 't2', title: 'Dismissed', start: now - 50 * min, end: now, endLabel: 'x', cps: [], dismissed: true }
  ],
  reminders: [
    { id: 'r1', title: 'Pick up prescription', when: now - 1 * min, forWho: 'J', done: false },
    { id: 'r2', title: 'Call the DMV', when: now - 1 * min, forWho: 'P', done: false },
    { id: 'r3', title: 'Already done', when: now - 1 * min, forWho: 'both', done: true },
    { id: 'r4', title: 'Future', when: now + 60 * min, forWho: 'both', done: false }
  ]
};
// checkpoint 30 fired ~20 min ago (outside window), 10-min checkpoint is 20s in the future
assert.deepEqual(dueEvents(state, now).map(e => e.body).sort(), ['Call the DMV', 'Pick up prescription']);
const later = now + 40000;                       // 10-minute checkpoint now due
const ev = dueEvents(state, later);
assert.ok(ev.some(e => e.title === 'Leave for dinner: Shoes on' && e.body === '10 min left' && e.who === 'both'));
assert.ok(!ev.some(e => /Dismissed/.test(e.title)), 'dismissed timers are silent');

mem.set('h-abc', { rev: 3, state });
mem.set('s-abc', [{ endpoint: 'https://push/J', keys: { p256dh: 'a', auth: 'b' }, who: 'J' }, { endpoint: 'https://push/P', keys: { p256dh: 'a', auth: 'b' }, who: 'P' }, { endpoint: 'https://push/gone', keys: { p256dh: 'a', auth: 'b' }, who: 'P' }]);
const sent = [];
const send = async (sub, p) => { if (sub.endpoint.endsWith('gone')) { const e = new Error('gone'); e.statusCode = 410; throw e; } sent.push([sub.who, p.body]); };
await runNotify({ store, send, now });
assert.deepEqual(sent.sort(), [['J', 'Pick up prescription'], ['P', 'Call the DMV']].sort());
assert.equal(mem.get('s-abc').length, 2, 'expired subscription pruned');
await runNotify({ store, send, now: now + 10000 });
assert.equal(sent.length, 2, 'no duplicate sends on the next minute');
await runNotify({ store, send, now: later });
assert.equal(sent.length, 4, 'checkpoint goes to both people');
// extending a timer creates a fresh alert (end changed)
state.timers[0].end += 10 * min; mem.set('h-abc', { rev: 4, state });
assert.ok(dueEvents(state, later + 10 * min + 30000).some(e => e.body === '10 min left'));
console.log('notify tests passed');
