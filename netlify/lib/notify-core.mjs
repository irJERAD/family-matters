// Finds timer checkpoints / timer ends / reminders that just became due and pushes them.
export function dueEvents(state, now, opts = {}) {
  const win = opts.windowMs || 4 * 60000, remWin = opts.reminderWindowMs || 30 * 60000;
  const out = [];
  for (const t of state.timers || []) {
    if (t.dismissed) continue;
    for (const c of t.cps || []) {
      const at = t.end - c.min * 60000;
      if (at >= t.start && at <= now && now - at <= win) out.push({ id: `t:${t.id}:${c.min}:${t.end}`, who: 'both', title: `${t.title}: ${c.label}`, body: `${c.min} min left` });
    }
    if (t.end <= now && now - t.end <= win) out.push({ id: `t:${t.id}:end:${t.end}`, who: 'both', title: t.title, body: t.endLabel || 'Time is up' });
  }
  for (const r of state.reminders || []) {
    if (r.done || r.when > now || now - r.when > remWin) continue;
    out.push({ id: `r:${r.id}:${r.when}`, who: r.forWho, title: 'Reminder', body: r.title });
  }
  return out;
}

export async function runNotify({ store, send, now = Date.now(), opts }) {
  const { blobs } = await store.list({ prefix: 'h-' });
  let sent = 0;
  for (const { key } of blobs) {
    const id = key.slice(2);
    const doc = await store.get(key, { type: 'json' });
    if (!doc || !doc.state) continue;
    let subs = (await store.get('s-' + id, { type: 'json' })) || [];
    if (!subs.length) continue;
    const done = (await store.get('x-' + id, { type: 'json' })) || {};
    let changed = false, subsChanged = false;
    for (const ev of dueEvents(doc.state, now, opts)) {
      if (done[ev.id]) continue;
      done[ev.id] = now; changed = true;
      for (const sub of subs.slice()) {
        if (ev.who !== 'both' && sub.who !== ev.who) continue;
        try { await send(sub, { title: ev.title, body: ev.body, tag: ev.id }); sent++; }
        catch (e) { if (e && (e.statusCode === 404 || e.statusCode === 410)) { subs = subs.filter(s => s.endpoint !== sub.endpoint); subsChanged = true; } }
      }
    }
    for (const k of Object.keys(done)) if (now - done[k] > 2 * 86400000) { delete done[k]; changed = true; }
    if (changed) await store.setJSON('x-' + id, done);
    if (subsChanged) await store.setJSON('s-' + id, subs);
  }
  return sent;
}
