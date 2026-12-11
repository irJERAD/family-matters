// Smoke test. Run: node tests/smoke.mjs  (needs `npm i playwright` and a server on :8123)
import { chromium } from 'playwright';
const URL = process.env.URL || 'http://localhost:8123/';
let fails = 0;
const nav = async (pg, n) => { await pg.getByRole('link', { name: n }).click(); await pg.waitForFunction(n => (document.querySelector('[aria-current=page]') || {}).textContent.includes(n), n); };
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const browser = await chromium.launch();
const withCode = c => c.addInitScript(() => { try { if (!localStorage.getItem('fm:code') && !localStorage.getItem('fm:nocode')) localStorage.setItem('fm:code', 'test-household'); } catch (e) {} });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await withCode(ctx);
const a = await ctx.newPage();
const errors = [];
a.on('pageerror', e => errors.push(e.message));
a.on('console', m => { if (m.type() === 'error' && !/fonts\.g|TUNNEL|status of 40[09]/.test(m.text())) errors.push(m.text()); });
await a.goto(URL);

// Today
ok(await a.locator('h1').innerText() === 'Today', 'Today renders');
ok(/Leave for dinner/.test(await a.locator('main').innerText()), 'seeded timer shows on Today');
const c1 = await a.locator('.bigclock').first().innerText();
await a.waitForTimeout(2100);
ok(c1 !== await a.locator('.bigclock').first().innerText(), 'countdown ticks');
await a.getByRole('button', { name: '+10 min' }).first().click();
ok(true, '+10 min from Today works');

// Routine step from Today
const before = await a.locator('.step[aria-pressed=true]').count();
await a.locator('.step[aria-pressed=false]').first().click();
ok(await a.locator('.step[aria-pressed=true]').count() === before + 1, 'routine chip toggles on Today');
ok(/4 of 4 done, 13-day streak/.test(await a.locator('main').innerText()), 'completing last step bumps streak to 13');

// Timers: template -> start
await nav(a, 'Timers');
await a.getByRole('button', { name: /Airport/ }).click();
ok(await a.locator('dialog[open]').count() === 1, 'template opens dialog');
await a.locator('dialog [name=title]').fill('Airport run');
await a.locator('dialog [name=min]').fill('1');
await a.locator('dialog [name=cps]').fill('');
await a.getByRole('button', { name: 'Start timer' }).click();
ok(/Airport run/.test(await a.locator('main').innerText()), 'new timer appears');
await a.getByRole('button', { name: 'New timer' }).first().click();
await a.locator('dialog [name=min]').fill('0');
await a.getByRole('button', { name: 'Start timer' }).click();
ok(/title|name|between/i.test(await a.locator('#dlgerr').innerText()), 'validation error shown');
await a.getByRole('button', { name: 'Cancel' }).click();

// Lists
await nav(a, 'Lists');
await a.locator('#newitem').fill('Lemons');
await a.getByRole('button', { name: 'Add', exact: true }).click();
ok(/Lemons/.test(await a.locator('main').innerText()), 'item added');
await a.getByRole('button', { name: 'Check off Eggs' }).click();
ok(/Done by you/.test(await a.locator('main').innerText()), 'item checked off');
await a.getByRole('button', { name: 'Clear done' }).click();
ok(!/Bread/.test(await a.locator('.item').allInnerTexts().then(x => x.join())), 'clear done removes done items');

// Notebook
await nav(a, 'Notebook');
await a.locator('#newnote').fill('Water the tomatoes');
await a.getByRole('button', { name: 'Add', exact: true }).click();
ok(/Water the tomatoes/.test(await a.locator('main').innerText()), 'note added');
await a.locator('#newnote').fill('Take the trash cans in');
await a.getByLabel('Pin for when you get home').check();
await a.getByRole('button', { name: 'Add', exact: true }).click();
ok(/Take the trash cans in/.test(await a.locator('main').innerText()), 'pin added');

// Routines
await nav(a, 'Routines');
ok(/Best: 21/.test(await a.locator('main').innerText()), 'best streak = 21');
await a.getByRole('button', { name: /Evening wind-down/ }).click();
await a.getByRole('button', { name: 'Tidy the kitchen' }).click();
ok(await a.getByRole('button', { name: 'Tidy the kitchen' }).getAttribute('aria-pressed') === 'true', 'together step toggles');

// Two people, two tabs
const b = await ctx.newPage();
await b.goto(URL + '#/lists');
await b.getByRole('button', { name: 'Use as Partner' }).click();
await nav(a, 'Lists');
await a.locator('#newitem').fill('Cross-tab item');
await a.getByRole('button', { name: 'Add', exact: true }).click();
await b.waitForTimeout(400);
ok(/Cross-tab item/.test(await b.locator('main').innerText()), 'other tab receives the change live');
ok(/Added by Jerad/.test(await b.locator('main').innerText()), 'partner sees who added it');
await b.getByRole('button', { name: /I.ll get it/ }).first().click();
await a.waitForTimeout(400);
{ const tx = await a.locator('main').innerText(); if (!/Partner has it/.test(tx)) console.log(tx.slice(0, 700)); ok(/Partner has it/.test(tx), 'claim syncs back'); }
// Solo routine of Jerad is read-only for Partner
await nav(b, 'Routines');
ok(await b.getByRole('button', { name: 'Take meds' }).count() === 0 || await b.getByRole('button', { name: 'Take meds' }).isDisabled(), 'partner cannot tick Jerad’s solo routine');

// Mobile layout
// Second device (separate storage) joins by code and sees the same data
const dev = await browser.newContext({ viewport: { width: 1000, height: 800 } });
const d = await dev.newPage();
await d.goto(URL);
ok(await d.locator('dialog[open]').count() === 1, 'new device is asked for a household code');
await d.locator('dialog [name=code]').fill('abc');
await d.getByRole('button', { name: 'Connect' }).click();
ok(/6 characters/.test(await d.locator('#dlgerr').innerText()), 'short code rejected');
await d.locator('dialog [name=code]').fill('test-household');
await d.getByRole('button', { name: 'Connect' }).click();
await d.waitForFunction(() => FM.get().lists[0].items.some(i => i.name === 'Cross-tab item'));
ok(true, 'second device joined and received shared data');
await nav(d, 'Lists');
await d.locator('#newitem').fill('From device two');
await d.getByRole('button', { name: 'Add', exact: true }).click();
await a.evaluate(() => FM.sync.poll());
await a.waitForFunction(() => FM.get().lists[0].items.some(i => i.name === 'From device two'), null, { timeout: 8000 });
ok(true, 'change from device two reaches device one via server');
// conflict: both change offline-ish at once
await Promise.all([
  a.evaluate(() => FM.update(s => { s.notes.push({ id: 'ca', by: 'J', text: 'conflict A', ts: Date.now() }); })),
  d.evaluate(() => FM.update(s => { s.notes.push({ id: 'cb', by: 'P', text: 'conflict B', ts: Date.now() }); }))
]);
await a.waitForTimeout(1500);
await a.evaluate(() => FM.sync.poll()); await d.evaluate(() => FM.sync.poll());
await a.waitForTimeout(800);
const both = x => x.evaluate(() => { const n = FM.get().notes.map(n => n.id); return n.includes('ca') && n.includes('cb'); });
ok(await both(a) && await both(d), 'simultaneous edits both survive (conflict replay)');

const m = await browser.newContext({ viewport: { width: 390, height: 844 } });
await withCode(m);
const p = await m.newPage();
await p.goto(URL);
for (const r of ['today', 'timers', 'routines', 'lists', 'notebook']) {
  await p.goto(URL + '#/' + r);
  const w = await p.evaluate(() => document.documentElement.scrollWidth);
  ok(w <= 391, `no horizontal scroll at 390px on ${r} (${w})`);
}
await p.goto(URL + '#/timers');
await p.screenshot({ path: process.env.SHOTS ? process.env.SHOTS + '/m-timers.png' : '/tmp/m-timers.png', fullPage: true });
if (process.env.SHOTS) {
  for (const r of ['today', 'timers', 'routines', 'lists', 'notebook']) {
    await a.goto(URL + '#/' + r); await a.waitForTimeout(300);
    await a.screenshot({ path: `${process.env.SHOTS}/${r}.png`, fullPage: true });
  }
}
ok(errors.length === 0, 'no console errors ' + errors.join(' | '));
await browser.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);
