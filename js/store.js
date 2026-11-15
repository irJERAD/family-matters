/* Family Matters data layer.
 * All state lives in one object persisted to localStorage. To move to a real
 * backend later, replace load()/persist() and keep the rest unchanged.
 * Two browser tabs share state through the "storage" event, so one tab can act
 * as Jerad and another as Partner while testing. */
(function () {
  var KEY = 'fm:state:v1';
  var ME_KEY = 'fm:me';
  var listeners = [];
  var state = null;

  function pad(n) { return String(n).padStart(2, '0'); }
  function dayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function keyOffset(daysAgo) {
    var d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return dayKey(d);
  }
  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3); }

  function seed() {
    var now = new Date();
    function at(h, m, plusDays) {
      var d = new Date(now);
      d.setDate(d.getDate() + (plusDays || 0));
      d.setHours(h, m, 0, 0);
      return d.getTime();
    }
    function nextWeekday(wd, h, m) {
      var d = new Date(now);
      var add = (wd - d.getDay() + 7) % 7 || 7;
      d.setDate(d.getDate() + add);
      d.setHours(h, m, 0, 0);
      return d.getTime();
    }
    var morningIds = ['m1', 'm2', 'm3', 'm4'];
    var morningLog = {};
    for (var i = 1; i <= 34; i++) { if (i !== 13) morningLog[keyOffset(i)] = { J: morningIds.slice() }; }
    morningLog[dayKey()] = { J: ['m1', 'm2', 'm3'] };
    var eveIds = ['e1', 'e2', 'e3'];
    var eveLog = {};
    for (i = 1; i <= 5; i++) eveLog[keyOffset(i)] = { shared: eveIds.slice() };
    var strIds = ['s1', 's2'];
    var strLog = {};
    for (i = 1; i <= 8; i++) {
      strLog[keyOffset(i)] = { J: strIds.slice() };
      if (i <= 6) strLog[keyOffset(i)].P = strIds.slice();
    }
    var t0 = Date.now();
    return {
      v: 1,
      people: {
        J: { name: 'Jerad', color: '#3D5AFE', fg: '#FFFFFF' },
        P: { name: 'Partner', color: '#FF8FB8', fg: '#1B1A2E' }
      },
      timers: [
        {
          id: uid(), title: 'Leave for dinner', by: 'J',
          start: t0 - 37 * 60000, end: t0 + 23 * 60000, endLabel: 'Out the door',
          cps: [{ min: 30, label: 'Start getting dressed' }, { min: 10, label: 'Shoes on, grab keys' }],
          dismissed: false
        },
        {
          id: uid(), title: 'Laundry', by: 'P',
          start: t0 - 6 * 60000, end: t0 + 34 * 60000, endLabel: 'Switch to the dryer',
          cps: [], dismissed: false
        }
      ],
      routines: [
        { id: 'r-morning', name: 'Morning routine', kind: 'solo', owner: 'J', color: '#3D5AFE', fg: '#FFFFFF',
          steps: [{ id: 'm1', name: 'Take meds' }, { id: 'm2', name: 'Drink water' }, { id: 'm3', name: 'Stretch or workout' }, { id: 'm4', name: 'Read emails' }],
          log: morningLog },
        { id: 'r-evening', name: 'Evening wind-down', kind: 'together', owner: null, color: '#FF8FB8', fg: '#1B1A2E',
          steps: [{ id: 'e1', name: 'Tidy the kitchen' }, { id: 'e2', name: 'Lay out tomorrow' }, { id: 'e3', name: 'Lights out by 10' }],
          log: eveLog },
        { id: 'r-stretch', name: 'Stretch', kind: 'side', owner: null, color: '#FFD23F', fg: '#1B1A2E',
          steps: [{ id: 's1', name: 'Ten minutes of stretching' }, { id: 's2', name: 'Walk around the block' }],
          log: strLog }
      ],
      lists: [
        { id: 'l-groc', name: 'Groceries', items: [
          { id: uid(), name: 'Eggs', by: 'J', claimedBy: null, done: false, doneBy: null },
          { id: uid(), name: 'Spinach', by: 'P', claimedBy: null, done: false, doneBy: null },
          { id: uid(), name: 'Coffee beans', by: 'J', claimedBy: 'P', done: false, doneBy: null },
          { id: uid(), name: 'Oat milk', by: 'P', claimedBy: null, done: false, doneBy: null },
          { id: uid(), name: 'Bread', by: 'P', claimedBy: null, done: true, doneBy: 'J' }
        ] },
        { id: 'l-house', name: 'House', items: [
          { id: uid(), name: 'Replace the hallway bulb', by: 'J', claimedBy: null, done: false, doneBy: null },
          { id: uid(), name: 'Fix the gate latch', by: 'P', claimedBy: 'J', done: false, doneBy: null },
          { id: uid(), name: 'Call about the kitchen sink', by: 'J', claimedBy: null, done: false, doneBy: null }
        ] },
        { id: 'l-wknd', name: 'Weekend', items: [
          { id: uid(), name: 'Farmers market', by: 'P', claimedBy: null, done: false, doneBy: null },
          { id: uid(), name: 'Return library books', by: 'J', claimedBy: null, done: false, doneBy: null }
        ] }
      ],
      reminders: [
        { id: uid(), title: 'Pick up prescription', when: at(17, 0), forWho: 'J', done: false },
        { id: uid(), title: 'Pay the water bill', when: nextWeekday(6, 10, 0), forWho: 'both', done: false },
        { id: uid(), title: 'Call about the car registration', when: nextWeekday(1, 9, 0), forWho: 'P', done: false }
      ],
      notes: [
        { id: uid(), by: 'J', text: 'Dinner at 7:45. Leaving at 7:30.', ts: at(9, 2) },
        { id: uid(), by: 'P', text: 'Farmers market before lunch', ts: at(9, 15) },
        { id: uid(), by: 'J', text: 'Call the plumber about the kitchen sink', ts: at(11, 40) },
        { id: uid(), by: 'P', text: 'Pick up dry cleaning on the way home', ts: at(13, 5) },
        { id: uid(), by: 'J', text: 'Dentist moved to Friday at 3', ts: at(10, 0, -1) },
        { id: uid(), by: 'P', text: 'Movie night, your pick this time', ts: at(18, 0, -2) },
        { id: uid(), by: 'J', text: 'Trash goes out tonight', ts: at(8, 0, -3) }
      ],
      pins: [
        { id: uid(), by: 'P', label: 'When you get home', text: 'Grab the package on the porch', ts: at(14, 14), done: false }
      ]
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var s = JSON.parse(raw); if (s && s.v === 1) return s; }
    } catch (e) { /* fall through to seed */ }
    return null;
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable: stay in memory */ }
  }
  function emit() { listeners.forEach(function (fn) { fn(); }); }

  var REV_KEY = 'fm:rev', CODE_KEY = 'fm:code';
  var pending = [];      // mutations not yet confirmed by the server
  var rev = 0, inflight = false, enabled = false, status = 'local', retries = 0;
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  function setStatus(x) { if (status !== x) { status = x; emit(); } }

  state = load();
  if (!state) { state = seed(); persist(); }
  rev = Number(lsGet(REV_KEY)) || 0;

  function adopt(newState, newRev) {
    state = newState;
    pending.forEach(function (fn) { try { fn(state); } catch (e) { /* skip bad replay */ } });
    rev = newRev; lsSet(REV_KEY, String(rev));
    persist();
  }

  window.addEventListener('storage', function (e) {
    if (e.key === KEY && e.newValue) {
      try { var n = JSON.parse(e.newValue); state = n; pending.forEach(function (fn) { fn(state); }); rev = Number(lsGet(REV_KEY)) || rev; emit(); } catch (err) { /* ignore bad write */ }
    }
  });

  function api(method, body, query) {
    return fetch('/api/state' + (query || ''), {
      method: method,
      headers: { 'x-household': lsGet(CODE_KEY) || '', 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store'
    });
  }

  function push() {
    if (!enabled || inflight || !pending.length) return Promise.resolve();
    inflight = true;
    var n = pending.length;
    return api('PUT', { baseRev: rev, state: state }).then(function (r) {
      return r.json().then(function (j) { return { status: r.status, j: j }; });
    }).then(function (o) {
      inflight = false;
      if (o.status === 200) { rev = o.j.rev; lsSet(REV_KEY, String(rev)); pending.splice(0, n); retries = 0; setStatus('online'); if (pending.length) return push(); }
      else if (o.status === 409 && retries < 5) { retries++; adopt(o.j.state, o.j.rev); emit(); return push(); }
      else setStatus('offline');
    }).catch(function () { inflight = false; setStatus('offline'); });
  }

  function poll() {
    if (!enabled) return;
    if (pending.length) { push(); return; }
    if (inflight) return;
    api('GET', null, '?rev=' + rev).then(function (r) { return r.json(); }).then(function (j) {
      if (j.same) { setStatus('online'); return; }
      if (j.state && j.rev !== rev && !pending.length) { adopt(j.state, j.rev); setStatus('online'); emit(); }
    }).catch(function () { setStatus('offline'); });
  }

  function update(fn) {
    fn(state);
    persist();
    if (enabled) { pending.push(fn); push(); }
    emit();
  }

  /* Is a sync backend deployed here? Probe without a code: the function answers 400 JSON. */
  function available() {
    return fetch('/api/state', { cache: 'no-store' }).then(function (r) {
      return (r.headers.get('content-type') || '').indexOf('json') !== -1 && r.status === 400;
    }).catch(function () { return false; });
  }

  /* Join (or create) a household. Server state wins if it exists, otherwise ours seeds it. */
  function connect(code) {
    lsSet(CODE_KEY, code);
    return api('GET', null, '?rev=-1').then(function (r) {
      if (r.status !== 200) return r.json().then(function (j) { lsSet(CODE_KEY, null); throw new Error(j.error || 'Could not connect'); });
      return r.json();
    }).then(function (j) {
      enabled = true; pending = [];
      if (j.state) { adopt(j.state, j.rev); setStatus('online'); emit(); return 'joined'; }
      rev = 0; lsSet(REV_KEY, '0');
      pending.push(function () {});
      setStatus('syncing');
      return push().then(function () { return 'created'; });
    });
  }
  function disconnect() { enabled = false; pending = []; lsSet(CODE_KEY, null); lsSet(REV_KEY, null); rev = 0; setStatus('local'); }

  function init() {
    return available().then(function (ok) {
      if (!ok) return 'unavailable';
      var code = lsGet(CODE_KEY);
      if (!code) return 'needs-code';
      return connect(code).then(function () { return 'connected'; }).catch(function () { enabled = true; setStatus('offline'); return 'connected'; });
    });
  }
  setInterval(poll, 4000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(); });
  window.addEventListener('online', poll);

  var meNow = null;
  function getMe() {
    if (meNow) return meNow;
    var m = null;
    try { m = sessionStorage.getItem(ME_KEY); } catch (e) { /* ignore */ }
    m = m || lsGet(ME_KEY);
    meNow = (m === 'J' || m === 'P') ? m : 'J';   // fixed per tab at load, so two tabs can be two people
    return meNow;
  }
  function setMe(id) {
    meNow = id;
    try { sessionStorage.setItem(ME_KEY, id); } catch (e) { /* ignore */ }
    lsSet(ME_KEY, id);
    emit();
  }

  window.FM = {
    get: function () { return state; },
    update: update,
    subscribe: function (fn) { listeners.push(fn); },
    reset: function () { update(function (s) { var n = seed(); Object.keys(s).forEach(function (k) { delete s[k]; }); Object.assign(s, n); }); },
    exportJSON: function () { return JSON.stringify(state, null, 2); },
    me: getMe,
    setMe: setMe,
    uid: uid,
    dayKey: dayKey,
    keyOffset: keyOffset,
    sync: { init: init, connect: connect, disconnect: disconnect, status: function () { return status; }, code: function () { return lsGet(CODE_KEY); }, poll: poll }
  };
})();
