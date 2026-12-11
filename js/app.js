/* Family Matters UI. Vanilla JS, hash routing, event delegation. */
(function () {
  var FM = window.FM;
  var viewEl = document.getElementById('view');
  var sideEl = document.getElementById('side');
  var dlg = document.getElementById('dlg');
  var toastsEl = document.getElementById('toasts');

  var ui = { listId: null, routineId: null };
  var seenCps = {};

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function S() { return FM.get(); }
  function me() { return FM.me(); }
  function other(id) { return id === 'J' ? 'P' : 'J'; }
  function nameOf(id) { return S().people[id].name; }
  function youOr(id) { return id === me() ? 'you' : nameOf(id); }
  function av(id, cls) {
    var p = S().people[id];
    return '<span class="av ' + (cls || '') + '" role="img" aria-label="' + esc(p.name) + '" style="background:' + p.color + ';color:' + p.fg + '">' + esc(p.name.charAt(0).toUpperCase()) + '</span>';
  }
  function fmtTime(ts) { return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  function sameDay(a, b) { return FM.dayKey(new Date(a)) === FM.dayKey(new Date(b)); }
  function fmtWhen(ts) {
    var now = Date.now(), d = new Date(ts);
    if (sameDay(ts, now)) return 'Today, ' + fmtTime(ts);
    if (sameDay(ts, now + 86400000)) return 'Tomorrow, ' + fmtTime(ts);
    var diff = (ts - now) / 86400000;
    var day = diff > 0 && diff < 6 ? d.toLocaleDateString([], { weekday: 'long' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    return day + ', ' + fmtTime(ts);
  }
  function forText(w) {
    if (w === 'both') return 'for both of you';
    return w === me() ? 'for you' : 'for ' + nameOf(w);
  }
  function clock(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    var p = function (n) { return String(n).padStart(2, '0'); };
    return h ? h + ':' + p(m) + ':' + p(ss) : p(m) + ':' + p(ss);
  }
  var ICON = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>',
    routine: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    book: '<path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6zM6 3v18M10 8h5M10 12h5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/>',
    pin: '<path d="M12 17v5M8 3h8l-1 7 3 3H6l3-3z"/>'
  };
  function svg(name, size, sw) {
    return '<svg aria-hidden="true" width="' + (size || 20) + '" height="' + (size || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 2) + '" stroke-linecap="round" stroke-linejoin="round">' + ICON[name] + '</svg>';
  }
  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    toastsEl.appendChild(t);
    setTimeout(function () { t.remove(); }, 6000);
  }

  /* ---------- timers ---------- */
  function liveTimers() {
    var now = Date.now();
    return S().timers.filter(function (t) { return !t.dismissed && now < t.end + 3600000; })
      .sort(function (a, b) { return a.end - b.end; });
  }
  function cpState(t, now) {
    var rem = t.end - now;
    var list = t.cps.slice().sort(function (a, b) { return b.min - a.min; }).map(function (c) { return { min: c.min, label: c.label, end: false }; });
    list.push({ min: 0, label: t.endLabel || 'Time is up', end: true });
    var nextFound = false;
    list.forEach(function (c) {
      c.reached = rem <= c.min * 60000;
      if (!c.reached && !nextFound) { c.next = true; nextFound = true; }
    });
    return list;
  }
  function nextCp(t, now) {
    var n = cpState(t, now).filter(function (c) { return c.next; })[0];
    return n ? { label: n.label, mins: Math.max(1, Math.ceil((t.end - now - n.min * 60000) / 60000)) } : null;
  }
  function sig(now) {
    return liveTimers().map(function (t) {
      return t.id + ':' + cpState(t, now).map(function (c) { return c.reached ? 1 : 0; }).join('') + (now >= t.end ? 'x' : '');
    }).join('|');
  }

  function timerCard(t, big) {
    var now = Date.now(), rem = t.end - now, total = t.end - t.start, over = rem <= 0;
    var by = t.by === me() ? 'you' : nameOf(t.by);
    var pct = Math.min(100, Math.max(0, (now - t.start) / total * 100));
    var cps = cpState(t, now);
    var dots = t.cps.map(function (c) { return '<div class="dot" style="left:' + (100 - c.min * 60000 / total * 100) + '%"></div>'; }).join('');
    var rows = '<div class="cp done"><span class="m">Start</span><span class="t">Started by ' + esc(by) + ' at ' + fmtTime(t.start) + '</span>' + svg('check', 22, 2.75) + '</div>' +
      cps.map(function (c) {
        var cls = c.reached ? 'done' : c.next ? 'next' : 'up';
        var tail = c.reached ? svg('check', 22, 2.75) : c.next ? '<span class="pill sm on" data-next-pill="' + t.id + '">In ' + Math.max(1, Math.ceil((rem - c.min * 60000) / 60000)) + ' min</span>' : '';
        return '<div class="cp ' + cls + '"><span class="m">' + c.min + ' min</span><span class="t">' + esc(c.label) + '</span>' + tail + '</div>';
      }).join('');
    return '<section class="card orange" aria-label="' + esc(t.title) + ' timer">' +
      '<p style="font-size:16px;font-weight:600">' + (over ? 'Time is up' : 'Ends ' + fmtTime(t.end)) + ', started by ' + esc(by) + '</p>' +
      '<h2 class="timer-title">' + esc(t.title) + '</h2>' +
      '<p class="bigclock" data-cd="' + t.id + '" role="timer" aria-label="Time left">' + clock(rem) + '</p>' +
      '<div class="bar" role="img" aria-label="' + Math.round(pct) + ' percent of the time has gone"><div class="fill" data-fill="' + t.id + '" style="width:' + pct + '%"></div>' + dots + '</div>' +
      '<div class="cps">' + rows + '</div>' +
      '<div class="acts">' +
      '<button class="btn line big" data-act="extend" data-id="' + t.id + '" data-min="5">+5 min</button>' +
      '<button class="btn line big" data-act="extend" data-id="' + t.id + '" data-min="10">+10 min</button>' +
      '<button class="btn big grow" data-act="finish" data-id="' + t.id + '">' + (over ? 'Dismiss' : 'We’re leaving') + '</button>' +
      '</div></section>';
  }

  var TEMPLATES = [
    { id: 'date', name: 'Date night', min: 60, color: 'var(--pink)', cls: 'rot1', endLabel: 'Out the door', cps: [{ min: 30, label: 'Start getting ready' }, { min: 15, label: 'Check the sitter and keys' }, { min: 5, label: 'Shoes on' }] },
    { id: 'church', name: 'Church', min: 45, color: 'var(--blue)', fg: '#fff', cls: 'rot2', endLabel: 'Out the door', cps: [{ min: 25, label: 'Get everyone dressed' }, { min: 10, label: 'Shoes on, grab bags' }] },
    { id: 'airport', name: 'Airport', min: 120, color: 'var(--yellow)', cls: 'rot3', endLabel: 'Leave for the airport', cps: [{ min: 90, label: 'Final pack check' }, { min: 60, label: 'Bags by the door' }, { min: 30, label: 'IDs and boarding passes' }, { min: 10, label: 'Lights off, lock up' }] },
    { id: 'errand', name: 'Quick errand', min: 20, color: 'var(--green)', cls: 'rot4', endLabel: 'Back home', cps: [] }
  ];

  /* ---------- routines ---------- */
  function rOwner(r, pid) { return r.kind === 'solo' ? r.owner : r.kind === 'together' ? 'shared' : pid; }
  function stepsDone(r, key, pid) { return ((r.log[key] || {})[rOwner(r, pid)]) || []; }
  function dayDone(r, key, pid) { var s = stepsDone(r, key, pid); return r.steps.length > 0 && r.steps.every(function (x) { return s.indexOf(x.id) !== -1; }); }
  function streak(r, pid) {
    var d = new Date(), n = 0;
    if (!dayDone(r, FM.dayKey(d), pid)) d.setDate(d.getDate() - 1);
    while (dayDone(r, FM.dayKey(d), pid)) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function bestStreak(r, pid) {
    var keys = Object.keys(r.log).sort();
    if (!keys.length) return 0;
    var p = keys[0].split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]), end = new Date(), run = 0, best = 0;
    while (d <= end) {
      if (dayDone(r, FM.dayKey(d), pid)) { run++; if (run > best) best = run; } else run = 0;
      d.setDate(d.getDate() + 1);
    }
    return best;
  }
  function canEdit(r) { return r.kind !== 'solo' || r.owner === me(); }
  function routineSub(r) {
    if (r.kind === 'solo') return (r.owner === me() ? 'Just you' : 'Just ' + nameOf(r.owner)) + ', ' + streak(r, r.owner) + '-day streak';
    if (r.kind === 'together') return 'Together, ' + streak(r, me()) + '-day streak';
    return 'Side by side: you ' + streak(r, me()) + ', ' + nameOf(other(me())) + ' ' + streak(r, other(me()));
  }
  function pidFor(r) { return r.kind === 'solo' ? r.owner : me(); }

  /* ---------- views ---------- */
  function shellHead(eyebrow, title, action) {
    return '<div class="head"><div><p class="eyebrow">' + esc(eyebrow) + '</p><h1>' + esc(title) + '</h1></div>' + (action || '') + '</div>';
  }

  function viewToday() {
    var now = Date.now(), s = S(), d = new Date();
    var timers = liveTimers();
    var t = timers[0];
    var timerBlock;
    if (t) {
      var over = t.end - now <= 0, nx = nextCp(t, now);
      timerBlock = '<section class="card orange c7" aria-label="Shared timer">' +
        '<div class="top"><p style="font-size:16px;font-weight:600">' + (over ? 'Time is up' : 'Shared timer, ends ' + fmtTime(t.end)) + '</p><a class="link" href="#/timers">Open timer</a></div>' +
        '<h2 style="font-size:30px;line-height:1.1;font-weight:700">' + esc(t.title) + '</h2>' +
        '<p class="bigclock" data-cd="' + t.id + '">' + clock(t.end - now) + '</p>' +
        '<div class="acts" style="margin-top:auto;justify-content:space-between;align-items:center">' +
        '<p class="pill" data-today-next="' + t.id + '">' + (nx && !over ? 'Next: ' + esc(nx.label.charAt(0).toLowerCase() + nx.label.slice(1)) + ' in ' + nx.mins + ' min' : over ? 'Time to go' : 'Nothing else before the end') + '</p>' +
        '<button class="btn big" data-act="extend" data-id="' + t.id + '" data-min="10">+10 min</button></div></section>';
    } else {
      timerBlock = '<section class="card orange c7" aria-label="Shared timer"><p style="font-size:16px;font-weight:600">No timer running</p>' +
        '<h2 style="font-size:30px;line-height:1.1;font-weight:700">Heading out soon?</h2>' +
        '<p style="font-size:17px;font-weight:500;margin:6px 0 14px">Start a shared timer and you both get every checkpoint.</p>' +
        '<div class="acts" style="margin-top:auto"><a class="btn big" href="#/timers">Start a timer</a></div></section>';
    }

    var mine = s.routines.filter(function (r) { return r.kind !== 'solo' || r.owner === me(); });
    var routine = mine[0];
    var routineBlock = '';
    if (routine) {
      var pid = pidFor(routine), done = stepsDone(routine, FM.dayKey(), pid);
      var others = mine.slice(1).map(function (r) {
        return '<button type="button" class="link" style="color:#fff;background:none;border:0;padding:0;text-decoration:underline" data-act="goroutine" data-id="' + r.id + '">' + esc(r.name) + ' ' + stepsDone(r, FM.dayKey(), pidFor(r)).length + '/' + r.steps.length + '</button>';
      }).join('');
      routineBlock = '<section class="card blue" style="border-radius:28px;gap:12px"><div class="top"><div><h2>' + esc(routine.name) + '</h2><p style="font-size:15px">' +
        done.length + ' of ' + routine.steps.length + ' done, ' + streak(routine, pid) + '-day streak</p></div><a class="link" href="#/routines" style="color:#fff">Open</a></div>' +
        '<div class="steps">' + routine.steps.map(function (st) {
          var on = done.indexOf(st.id) !== -1;
          return '<button type="button" class="step" aria-pressed="' + on + '" aria-label="' + esc(st.name) + '" data-act="step" data-r="' + routine.id + '" data-s="' + st.id + '">' + (on ? svg('check', 16, 3) : '') + esc(st.name.split(' ')[0].replace(/[,.]$/, '')) + '</button>';
        }).join('') + '</div>' + (others ? '<div style="display:flex;flex-wrap:wrap;gap:4px 16px;font-size:14px;font-weight:600">' + others + '</div>' : '') + '</section>';
    }

    var pin = s.pins.filter(function (p) { return !p.done; })[0];
    var pinTile = pin
      ? '<a class="tile note" href="#/notebook"><span class="k" style="display:flex;gap:6px;align-items:center">' + svg('pin', 16, 2.25) + esc(pin.label) + '</span><span class="v">' + esc(pin.text) + '</span><span class="s">From ' + esc(youOr(pin.by) === 'you' ? 'you' : nameOf(pin.by)) + '</span></a>'
      : '<a class="tile note" href="#/notebook"><span class="k">Pinned notes</span><span class="v">Nothing waiting for when you get home</span></a>';
    var g = s.lists[0], left = g ? g.items.filter(function (i) { return !i.done; }) : [];
    var cl = left.filter(function (i) { return i.claimedBy && i.claimedBy !== me(); })[0];
    var grocTile = g ? '<a class="tile groc" href="#/lists"><span class="k" style="font-size:16px">' + esc(g.name) + '</span><span class="n">' + left.length + '</span><span class="s">' + (left.length === 1 ? 'item' : 'items') + ' left' + (cl ? ', ' + esc(nameOf(cl.claimedBy)) + ' has the ' + esc(cl.name.toLowerCase()) : '') + '</span></a>' : '';

    var todays = s.notes.filter(function (n) { return sameDay(n.ts, now); }).sort(function (a, b) { return a.ts - b.ts; }).slice(-3);
    var notesHtml = todays.length ? todays.map(function (n) {
      return '<div class="entry">' + av(n.by, 'sm') + '<span class="x">' + esc(n.text) + '</span><span class="tm">' + fmtTime(n.ts) + '</span></div>';
    }).join('') : '<p class="empty">Nothing on today’s page yet.</p>';

    var rems = s.reminders.filter(function (r) { return !r.done && (r.forWho === 'both' || r.forWho === me()); }).sort(function (a, b) { return a.when - b.when; }).slice(0, 3);
    var remHtml = rems.length ? rems.map(remRow).join('') : '<p class="empty">No reminders waiting.</p>';

    return '<div class="wrap">' +
      '<div class="head"><div><p class="eyebrow">' + d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) + '</p><h1>Today</h1></div>' +
      '<a class="btn" href="#/timers">' + svg('plus', 18, 2.5) + 'Start a timer</a></div>' +
      '<div class="row">' + timerBlock + '<div class="col c5">' + routineBlock + '<div class="tiles">' + pinTile + grocTile + '</div></div></div>' +
      '<div class="row top"><section class="card yellow c7"><div class="top"><h2>What are we doing today?</h2><a class="link" href="#/notebook">Open notebook</a></div>' + notesHtml + '</section>' +
      '<section class="card pink c5" style="gap:0"><div class="top"><h2>Reminders</h2><a class="link" href="#/lists">See all</a></div>' + remHtml + '</section></div></div>';
  }

  function remRow(r) {
    return '<div class="rem">' + svg('bell', 22, 2.25) + '<span class="tx"><b>' + esc(r.title) + '</b><small>' + esc(fmtWhen(r.when)) + ', ' + forText(r.forWho) + '</small></span>' +
      '<button type="button" class="chk ring" aria-pressed="false" aria-label="Mark ' + esc(r.title) + ' done" data-act="remdone" data-id="' + r.id + '"><i>' + svg('check', 16, 3) + '</i></button></div>';
  }

  function viewTimers() {
    var now = Date.now(), timers = liveTimers(), main = timers[0], rest = timers.slice(1);
    var mainHtml = main ? timerCard(main) :
      '<section class="card white c7" style="padding:32px 28px"><h2 style="font-size:30px">No timers running</h2><p class="muted" style="font-size:17px;font-weight:500">Pick a template or start a new timer. Both of you get every checkpoint.</p>' +
      '<div class="acts"><button class="btn big" data-act="newtimer">New timer</button></div></section>';
    var also = rest.map(function (t) {
      return '<section class="card white run" style="flex-direction:row;padding:18px 20px">' + av(t.by, 'lg') + '<span class="grow"><span class="muted" style="font-size:13px;font-weight:600">Also running, started by ' + esc(youOr(t.by)) + '</span><span style="font-size:19px;font-weight:700">' + esc(t.title) + '</span></span>' +
        '<span class="big" data-cd="' + t.id + '">' + clock(t.end - now) + '</span>' +
        '<button class="btn line" data-act="finish" data-id="' + t.id + '" aria-label="Dismiss ' + esc(t.title) + '">Done</button></section>';
    }).join('');
    var tpls = TEMPLATES.map(function (t) {
      return '<button type="button" class="tpl ' + t.cls + '" style="background:' + t.color + ';color:' + (t.fg || 'var(--ink)') + '" data-act="tpl" data-id="' + t.id + '"><b>' + t.name + '</b><span>' + (t.min >= 120 ? t.min / 60 + ' hr' : t.min + ' min') + ', ' + (t.cps.length ? t.cps.length + ' checkpoints' : 'no checkpoints') + '</span></button>';
    }).join('');
    return '<div class="wrap">' + shellHead('Both of you get every checkpoint', 'Timers', '<button class="btn" data-act="newtimer">' + svg('plus', 18, 2.5) + 'New timer</button>') +
      '<div class="row top"><div class="c7" style="display:flex">' + mainHtml + '</div><div class="col c5">' + also +
      '<section style="display:flex;flex-direction:column;gap:12px"><h2>Start from a template</h2><div class="tpls">' + tpls + '</div></section></div></div></div>';
  }

  function viewRoutines() {
    var s = S();
    if (!ui.routineId || !s.routines.some(function (r) { return r.id === ui.routineId; })) ui.routineId = s.routines[0] && s.routines[0].id;
    var cur = s.routines.filter(function (r) { return r.id === ui.routineId; })[0];
    var cards = s.routines.map(function (r) {
      return '<button type="button" class="rcard" aria-pressed="' + (r.id === ui.routineId) + '" style="background:' + r.color + ';color:' + r.fg + '" data-act="pickroutine" data-id="' + r.id + '"><b>' + esc(r.name) + '</b><span>' + esc(routineSub(r)) + '</span></button>';
    }).join('');
    var detail = '<section class="card white c7"><p class="muted">Create a routine to get started.</p></section>';
    if (cur) {
      var pid = pidFor(cur), key = FM.dayKey(), done = stepsDone(cur, key, pid), editable = canEdit(cur);
      var count = done.length;
      var stepHtml = cur.steps.map(function (st) {
        var on = done.indexOf(st.id) !== -1;
        return '<button type="button" class="stepb" aria-pressed="' + on + '"' + (editable ? '' : ' disabled') + ' data-act="step" data-r="' + cur.id + '" data-s="' + st.id + '"><span class="chk" style="pointer-events:none"><i>' + (on ? svg('check', 16, 3) : '') + '</i></span><span>' + esc(st.name) + '</span></button>';
      }).join('');
      var now = new Date(), y = now.getFullYear(), m = now.getMonth(), first = new Date(y, m, 1).getDay(), dim = new Date(y, m + 1, 0).getDate();
      var cells = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(function (d) { return '<span class="dh" aria-hidden="true">' + d + '</span>'; }).join('');
      for (var b = 0; b < first; b++) cells += '<span></span>';
      var doneDays = 0;
      for (var dd = 1; dd <= dim; dd++) {
        var k = FM.dayKey(new Date(y, m, dd)), isToday = dd === now.getDate(), future = dd > now.getDate(), dn = dayDone(cur, k, pid);
        if (dn && !future) doneDays++;
        var cls = isToday ? 'today' + (dn ? ' done' : '') : dn ? 'done' : future ? 'future' : 'missed';
        var state = isToday ? (dn ? 'done, today' : 'today, in progress') : dn ? 'done' : future ? 'upcoming' : 'missed';
        cells += '<span class="d ' + cls + '" role="img" aria-label="' + now.toLocaleDateString([], { month: 'long' }) + ' ' + dd + ', ' + state + '">' + dd + '</span>';
      }
      var who = cur.kind === 'solo' ? (cur.owner === me() ? 'Every day, just you.' : 'Only ' + nameOf(cur.owner) + ' can check these off.') : cur.kind === 'together' ? 'Every day, together.' : 'Every day, side by side.';
      detail = '<div class="col c7"><section class="card white" style="padding:24px 28px"><div class="top"><h2 style="font-size:28px">' + esc(cur.name) + '</h2></div><p class="muted" style="font-size:16px;font-weight:500">' + count + ' of ' + cur.steps.length + ' done today. ' + who + '</p>' +
        '<div style="margin-top:6px">' + stepHtml + '</div></section>' +
        '<section class="card white" style="padding:24px 28px"><div class="top"><h2>' + now.toLocaleDateString([], { month: 'long' }) + '</h2><span class="muted" style="font-size:14px;font-weight:600">' + doneDays + ' of ' + now.getDate() + ' days</span></div><div class="cal" style="margin-top:8px">' + cells + '</div></section></div>';
      var big = '<section class="card blue" style="border-radius:28px;padding:24px 28px"><p style="font-size:16px;font-weight:600">Current streak</p><p class="streak" aria-label="' + streak(cur, pid) + ' day streak">' + streak(cur, pid) + '</p><p style="font-size:16px;font-weight:600">day streak</p><p style="font-size:15px;opacity:.9">Best: ' + bestStreak(cur, pid) + '</p></section>';
      return '<div class="wrap">' + shellHead('One good day at a time', 'Routines', '<button class="btn" data-act="newroutine">' + svg('plus', 18, 2.5) + 'New routine</button>') +
        '<div class="row top">' + detail + '<div class="col c5">' + big + '<div class="rcards">' + cards + '</div></div></div></div>';
    }
    return '<div class="wrap">' + shellHead('One good day at a time', 'Routines', '<button class="btn" data-act="newroutine">New routine</button>') + '<div class="row top">' + detail + '</div></div>';
  }

  function viewLists() {
    var s = S();
    if (!ui.listId || !s.lists.some(function (l) { return l.id === ui.listId; })) { try { ui.listId = sessionStorage.getItem('fm:list'); } catch (e) { /* none */ } }
    if (!s.lists.some(function (l) { return l.id === ui.listId; })) ui.listId = s.lists[0] && s.lists[0].id;
    var cur = s.lists.filter(function (l) { return l.id === ui.listId; })[0];
    var tabs = s.lists.map(function (l) {
      var left = l.items.filter(function (i) { return !i.done; }).length;
      return '<button type="button" role="tab" class="tab" aria-selected="' + (l.id === ui.listId) + '" data-act="picklist" data-id="' + l.id + '">' + esc(l.name) + ', ' + left + '</button>';
    }).join('');
    var body = '<p class="empty muted">Make a list to get started.</p>', n = 0;
    if (cur) {
      n = cur.items.filter(function (i) { return !i.done; }).length;
      var items = cur.items.slice().sort(function (a, b) { return (a.done ? 1 : 0) - (b.done ? 1 : 0); });
      body = items.length ? items.map(function (it) {
        var sub = it.done ? 'Done by ' + esc(youOr(it.doneBy)) : 'Added by ' + esc(youOr(it.by));
        var claim = it.done ? '' : '<button type="button" class="claim' + (it.claimedBy ? ' on' : '') + '" data-act="claim" data-l="' + cur.id + '" data-id="' + it.id + '">' +
          (it.claimedBy ? (it.claimedBy === me() ? 'You have it' : esc(nameOf(it.claimedBy)) + ' has it') : 'I’ll get it') + '</button>';
        return '<div class="item' + (it.done ? ' done' : '') + '"><button type="button" class="chk" aria-pressed="' + it.done + '" aria-label="' + (it.done ? 'Mark ' : 'Check off ') + esc(it.name) + (it.done ? ' not done' : '') + '" data-act="item" data-l="' + cur.id + '" data-id="' + it.id + '"><i>' + (it.done ? svg('check', 16, 3) : '') + '</i></button>' +
          '<span class="nm"><b>' + esc(it.name) + '</b><small>' + sub + '</small></span>' + claim + '</div>';
      }).join('') : '<p class="empty muted" style="padding:14px 12px">Nothing here yet.</p>';
    }
    var anyDone = cur && cur.items.some(function (i) { return i.done; });
    var rems = s.reminders.filter(function (r) { return !r.done && (r.forWho === 'both' || r.forWho === me()); }).sort(function (a, b) { return a.when - b.when; });
    return '<div class="wrap">' + shellHead('Claim it, check it off, done', 'Lists', '<button class="btn" data-act="newlist">' + svg('plus', 18, 2.5) + 'New list</button>') +
      '<div role="tablist" aria-label="Lists" class="tabs">' + tabs + '</div>' +
      '<div class="row top"><section class="card white c7" style="padding:18px 12px 0;gap:0"><div class="top" style="padding:0 12px 6px"><h2>' + esc(cur ? cur.name : 'Lists') + '</h2><span class="muted" style="font-size:14px;font-weight:600">' + (n === 0 && cur && cur.items.length ? 'All done' : n + ' left of ' + (cur ? cur.items.length : 0)) + '</span></div>' + body +
      (cur ? '<form class="addrow" data-form="additem" autocomplete="off"><label class="sr" for="newitem">Add an item</label><input id="newitem" name="name" placeholder="Add an item" maxlength="120" required><button class="btn" type="submit">Add</button>' + (anyDone ? '<button class="btn line" type="button" data-act="cleardone" data-l="' + cur.id + '">Clear done</button>' : '') + '</form>' : '') + '</section>' +
      '<section class="card pink c5" style="gap:0;border-radius:6px 28px 28px 28px"><div class="top"><h2>Reminders</h2><button type="button" class="btn line" style="min-height:44px;padding:0 14px;font-size:15px" data-act="newreminder">New</button></div>' +
      (rems.length ? rems.map(remRow).join('') : '<p class="empty">No reminders waiting.</p>') + '</section></div></div>';
  }

  function viewNotebook() {
    var s = S(), now = Date.now();
    var todays = s.notes.filter(function (n) { return sameDay(n.ts, now); }).sort(function (a, b) { return a.ts - b.ts; });
    var entries = todays.length ? todays.map(function (n) {
      return '<div class="entry">' + av(n.by, 'sm') + '<span class="x">' + esc(n.text) + '</span><span class="tm">' + fmtTime(n.ts) + '</span></div>';
    }).join('') : '<p class="empty">Nothing on today’s page yet. Add the first thing.</p>';
    var pins = s.pins.filter(function (p) { return !p.done; });
    var pinHtml = pins.length ? pins.map(function (p) {
      return '<div class="entry" style="align-items:center"><button type="button" class="chk ring" aria-pressed="false" aria-label="Mark done: ' + esc(p.text) + '" data-act="pindone" data-id="' + p.id + '"><i>' + svg('check', 16, 3) + '</i></button><span class="x" style="font-size:19px;font-weight:700">' + esc(p.text) + '<br><small style="font-size:14px;font-weight:500">From ' + esc(youOr(p.by)) + ', ' + fmtTime(p.ts) + '</small></span></div>';
    }).join('') : '<p class="empty">Nothing pinned.</p>';
    var days = {};
    s.notes.filter(function (n) { return !sameDay(n.ts, now); }).sort(function (a, b) { return b.ts - a.ts; }).forEach(function (n) {
      if (now - n.ts < 7 * 86400000) { var k = FM.dayKey(new Date(n.ts)); if (!days[k]) days[k] = n; }
    });
    var older = Object.keys(days).sort().reverse().map(function (k) {
      var n = days[k], when = sameDay(n.ts, now - 86400000) ? 'Yesterday' : new Date(n.ts).toLocaleDateString([], { weekday: 'long' });
      return '<div><b>' + esc(when) + '</b><span style="font-size:17px;font-weight:600">' + esc(n.text) + '</span></div>';
    }).join('') || '<p class="empty muted">Nothing earlier this week.</p>';
    return '<div class="wrap">' + shellHead(new Date().toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }), 'Notebook') +
      '<div class="row top"><div class="col c7"><section class="card yellow"><h2>What are we doing today?</h2>' + entries +
      '<form class="nb-form" data-form="addnote" autocomplete="off"><label class="sr" for="newnote">Add to today’s page</label><input type="text" id="newnote" name="text" placeholder="Add to today’s page" maxlength="200" required>' +
      '<label><input type="checkbox" name="pin"> Pin for when you get home</label><button class="btn" type="submit">Add</button></form></section></div>' +
      '<div class="col c5"><section class="card white" style="border-radius:24px"><h2>Pinned for when you get home</h2>' + pinHtml + '</section>' +
      '<section class="card white" style="border-radius:24px"><h2>Earlier this week</h2><div class="old">' + older + '</div></section></div></div></div>';
  }

  var ROUTES = {
    today: { title: 'Today', icon: 'sun', bg: '#ECE9FA', view: viewToday },
    timers: { title: 'Timers', icon: 'timer', bg: '#FF7A2F', view: viewTimers },
    routines: { title: 'Routines', icon: 'routine', bg: '#3D5AFE', fg: '#fff', view: viewRoutines },
    lists: { title: 'Lists', icon: 'list', bg: '#3DDC97', view: viewLists },
    notebook: { title: 'Notebook', icon: 'book', bg: '#FFD23F', view: viewNotebook }
  };
  function route() {
    var h = (location.hash || '#/today').replace('#/', '');
    return ROUTES[h] ? h : 'today';
  }

  function syncText() {
    var st = FM.sync.status();
    return { local: 'This device only', online: 'Synced with household', syncing: 'Connecting...', offline: 'Offline, will retry' }[st] || '';
  }
  function renderSide() {
    var r = route(), p = S().people;
    sideEl.innerHTML = '<div class="brand"><a href="#/today">Family Matters</a><div class="who" role="group" aria-label="Who is using this screen">' +
      ['J', 'P'].map(function (id) {
        return '<button type="button" class="av" aria-pressed="' + (me() === id) + '" aria-label="Use as ' + esc(p[id].name) + '" data-act="me" data-id="' + id + '" style="background:' + p[id].color + ';color:' + p[id].fg + '">' + esc(p[id].name.charAt(0).toUpperCase()) + '</button>';
      }).join('') + '</div></div><p class="as">Using as ' + esc(p[me()].name) + '</p><p class="as" style="margin-top:-18px" id="syncstat">' + syncText() + '</p>' +
      '<nav class="nav" aria-label="Main">' + Object.keys(ROUTES).map(function (k) {
        var x = ROUTES[k];
        return '<a href="#/' + k + '"' + (k === r ? ' aria-current="page"' : '') + '><span class="ic" style="background:' + x.bg + ';color:' + (x.fg || 'var(--ink)') + '">' + svg(x.icon, 20, 2) + '</span>' + x.title + '</a>';
      }).join('') + '</nav>' +
      '<details class="tools"><summary>Testing tools</summary><div class="tl"><button type="button" data-act="rename">Rename people</button>' + (FM.sync.code() ? '<button type="button" data-act="leave">Stop syncing</button>' : '') + '<button type="button" data-act="household">' + (FM.sync.code() ? 'Household code' : 'Sync with partner') + '</button><button type="button" data-act="notify">Turn on alerts</button><button type="button" data-act="export">Download data (JSON)</button><button type="button" data-act="reset">Reset demo data</button></div></details>';
  }

  function render() {
    var keep = document.activeElement && document.activeElement.id;
    var r = route();
    renderSide();
    viewEl.innerHTML = ROUTES[r].view();
    document.title = ROUTES[r].title + ' | Family Matters';
    if (keep) { var el = document.getElementById(keep); if (el) el.focus(); }
    lastSig = sig(Date.now());
  }

  /* ---------- dialogs ---------- */
  function openForm(o) {
    dlg.innerHTML = '<form method="dialog" class="dlg" id="dlgform" novalidate><h2 id="dlg-title">' + esc(o.title) + '</h2>' +
      o.fields.map(function (f, i) {
        var id = 'f' + i, input;
        if (f.type === 'textarea') input = '<textarea id="' + id + '" name="' + f.name + '">' + esc(f.value || '') + '</textarea>';
        else if (f.type === 'select') input = '<select id="' + id + '" name="' + f.name + '">' + f.options.map(function (op) { return '<option value="' + esc(op[0]) + '"' + (op[0] === f.value ? ' selected' : '') + '>' + esc(op[1]) + '</option>'; }).join('') + '</select>';
        else input = '<input id="' + id + '" name="' + f.name + '" type="' + (f.type || 'text') + '" value="' + esc(f.value == null ? '' : f.value) + '"' + (f.min ? ' min="' + f.min + '"' : '') + ' autocomplete="off">';
        return '<div class="fld"><label for="' + id + '">' + esc(f.label) + '</label>' + input + (f.hint ? '<span class="hint">' + esc(f.hint) + '</span>' : '') + '</div>';
      }).join('') + '<p class="err" id="dlgerr" role="alert"></p><div class="acts"><button type="button" class="btn line" data-act="cancel">Cancel</button><button type="submit" class="btn" value="ok">' + esc(o.submit || 'Save') + '</button></div></form>';
    var form = dlg.querySelector('form');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = {};
      o.fields.forEach(function (f, i) { v[f.name] = form.elements[f.name].value.trim(); });
      var err = o.onSubmit(v);
      if (err) { document.getElementById('dlgerr').textContent = err; return; }
      dlg.close();
      render();
    });
    if (!dlg.open) dlg.showModal();
    var first = form.querySelector('input,textarea,select');
    if (first) first.focus();
  }

  function timerForm(tpl) {
    var cpText = tpl ? tpl.cps.map(function (c) { return c.min + ' ' + c.label; }).join('\n') : '';
    openForm({
      title: tpl ? tpl.name : 'New timer', submit: 'Start timer',
      fields: [
        { name: 'title', label: 'What is it for?', value: tpl ? tpl.name : '' },
        { name: 'min', label: 'Minutes', type: 'number', min: 1, value: tpl ? tpl.min : 30 },
        { name: 'endLabel', label: 'When it ends', value: tpl ? tpl.endLabel : 'Time is up' },
        { name: 'cps', label: 'Checkpoints', type: 'textarea', value: cpText, hint: 'One per line: minutes left, then what to do. Example: 10 Shoes on' }
      ],
      onSubmit: function (v) {
        var min = parseInt(v.min, 10);
        if (!v.title) return 'Give the timer a name.';
        if (!(min >= 1 && min <= 1440)) return 'Minutes needs to be between 1 and 1440.';
        var cps = [];
        v.cps.split('\n').forEach(function (line) {
          var m = line.trim().match(/^(\d+)\s*(?:min|m)?\s*[,:\-]?\s*(.*)$/i);
          if (m && +m[1] > 0 && +m[1] < min) cps.push({ min: +m[1], label: m[2] || 'Checkpoint' });
        });
        var now = Date.now();
        FM.update(function (s) {
          s.timers.push({ id: FM.uid(), title: v.title, by: me(), start: now, end: now + min * 60000, endLabel: v.endLabel || 'Time is up', cps: cps, dismissed: false });
        });
        askNotify();
        toast('Timer started. ' + nameOf(other(me())) + ' sees it too.');
        if (route() !== 'timers') location.hash = '#/timers';
      }
    });
  }

  /* ---------- notifications ---------- */
  function askNotify() {
    if ('Notification' in window && Notification.permission === 'default') { try { Notification.requestPermission(); } catch (e) { /* unsupported */ } }
  }
  function alertCp(t, c) {
    var msg = c.end ? t.title + ': ' + c.label : t.title + ', ' + c.min + ' min left: ' + c.label;
    toast(msg);
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Family Matters', { body: msg }); } catch (e) { /* ignore */ }
  }

  /* ---------- web push (alerts while the app is closed) ---------- */
  function b64key(k) {
    var pad = '='.repeat((4 - k.length % 4) % 4), raw = atob((k + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw.split('').map(function (c) { return c.charCodeAt(0); }));
  }
  function pushSupported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function postSub(sub) {
    return fetch('/api/push', { method: 'POST', headers: { 'content-type': 'application/json', 'x-household': FM.sync.code() || '' }, body: JSON.stringify({ action: 'subscribe', sub: sub.toJSON(), who: me() }) });
  }
  function enablePush() {
    if (!FM.sync.code()) { toast('Turn on sync first, so alerts can reach both of you.'); return Promise.resolve(); }
    if (!pushSupported()) {
      var ios = /iphone|ipad/i.test(navigator.userAgent);
      toast(ios ? 'On iPhone, add this site to your Home Screen first, then open it from there.' : 'This browser cannot show alerts when the app is closed.');
      return Promise.resolve();
    }
    return Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') { toast('Alerts are blocked. Allow notifications for this site in browser settings.'); return; }
      return navigator.serviceWorker.ready.then(function (reg) {
        return fetch('/api/push').then(function (r) { return r.json(); }).then(function (k) {
          if (!k.publicKey) { toast('Alerts are not set up on the server yet.'); return; }
          return reg.pushManager.getSubscription().then(function (sub) {
            return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64key(k.publicKey) });
          }).then(postSub).then(function (r) { toast(r.ok ? 'Alerts are on for this device, as ' + nameOf(me()) + '.' : 'Could not turn on alerts.'); });
        });
      });
    }).catch(function () { toast('Could not turn on alerts on this device.'); });
  }
  function syncPushWho() {
    if (!pushSupported() || Notification.permission !== 'granted' || !FM.sync.code()) return;
    navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) { if (sub) postSub(sub); }).catch(function () { /* ignore */ });
  }
  if ('serviceWorker' in navigator) { window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* needs https or localhost */ }); }); }

  /* ---------- actions ---------- */
  var actions = {
    me: function (d) { FM.setMe(d.id); syncPushWho(); },
    cancel: function () { dlg.close(); },
    newtimer: function () { timerForm(null); },
    tpl: function (d) { timerForm(TEMPLATES.filter(function (t) { return t.id === d.id; })[0]); },
    extend: function (d) { FM.update(function (s) { var t = s.timers.filter(function (x) { return x.id === d.id; })[0]; if (t) t.end += (+d.min) * 60000; }); toast('Added ' + d.min + ' minutes for both of you.'); },
    finish: function (d) { FM.update(function (s) { var t = s.timers.filter(function (x) { return x.id === d.id; })[0]; if (t) t.dismissed = true; }); },
    step: function (d) {
      FM.update(function (s) {
        var r = s.routines.filter(function (x) { return x.id === d.r; })[0];
        if (!r || !canEdit(r)) return;
        var key = FM.dayKey(), ow = rOwner(r, me());
        r.log[key] = r.log[key] || {};
        var arr = r.log[key][ow] = r.log[key][ow] || [];
        var i = arr.indexOf(d.s);
        if (i === -1) arr.push(d.s); else arr.splice(i, 1);
      });
    },
    pickroutine: function (d) { ui.routineId = d.id; render(); },
    goroutine: function (d) { ui.routineId = d.id; location.hash = '#/routines'; },
    newroutine: function () {
      openForm({
        title: 'New routine', submit: 'Create routine',
        fields: [
          { name: 'name', label: 'Name' },
          { name: 'kind', label: 'Who does it?', type: 'select', value: 'solo', options: [['solo', 'Just me'], ['together', 'Together, one shared checklist'], ['side', 'Side by side, each has their own']] },
          { name: 'steps', label: 'Steps', type: 'textarea', hint: 'One per line' }
        ],
        onSubmit: function (v) {
          var steps = v.steps.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
          if (!v.name) return 'Give the routine a name.';
          if (!steps.length) return 'Add at least one step.';
          var palette = [['#FF7A2F', '#1B1A2E'], ['#3DDC97', '#1B1A2E'], ['#FF8FB8', '#1B1A2E'], ['#FFD23F', '#1B1A2E'], ['#3D5AFE', '#FFFFFF']];
          var id = 'r-' + FM.uid();
          FM.update(function (s) {
            var c = palette[s.routines.length % palette.length];
            s.routines.push({ id: id, name: v.name, kind: v.kind, owner: v.kind === 'solo' ? me() : null, color: c[0], fg: c[1], steps: steps.map(function (n, i) { return { id: 's' + i + FM.uid(), name: n }; }), log: {} });
          });
          ui.routineId = id; render();
        }
      });
    },
    picklist: function (d) { ui.listId = d.id; try { sessionStorage.setItem('fm:list', d.id); } catch (e) { /* ignore */ } render(); },
    item: function (d) {
      FM.update(function (s) {
        var l = s.lists.filter(function (x) { return x.id === d.l; })[0], it = l && l.items.filter(function (x) { return x.id === d.id; })[0];
        if (!it) return;
        it.done = !it.done; it.doneBy = it.done ? me() : null;
        if (it.done) it.claimedBy = null;
      });
    },
    claim: function (d) {
      FM.update(function (s) {
        var l = s.lists.filter(function (x) { return x.id === d.l; })[0], it = l && l.items.filter(function (x) { return x.id === d.id; })[0];
        if (!it) return;
        it.claimedBy = it.claimedBy === me() ? null : it.claimedBy ? me() : me();
      });
    },
    cleardone: function (d) { FM.update(function (s) { var l = s.lists.filter(function (x) { return x.id === d.l; })[0]; if (l) l.items = l.items.filter(function (i) { return !i.done; }); }); },
    newlist: function () {
      openForm({
        title: 'New list', submit: 'Create list', fields: [{ name: 'name', label: 'List name' }],
        onSubmit: function (v) {
          if (!v.name) return 'Give the list a name.';
          var id = 'l-' + FM.uid();
          FM.update(function (s) { s.lists.push({ id: id, name: v.name, items: [] }); });
          ui.listId = id; render();
        }
      });
    },
    newreminder: function () {
      var d = new Date(Date.now() + 3600000); d.setMinutes(0, 0, 0);
      var local = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + 'T' + String(d.getHours()).padStart(2, '0') + ':00';
      openForm({
        title: 'New reminder', submit: 'Add reminder',
        fields: [
          { name: 'title', label: 'Remind us to' },
          { name: 'when', label: 'When', type: 'datetime-local', value: local },
          { name: 'forWho', label: 'Who is it for?', type: 'select', value: me(), options: [[me(), 'Me'], [other(me()), nameOf(other(me()))], ['both', 'Both of us']] }
        ],
        onSubmit: function (v) {
          var ts = new Date(v.when).getTime();
          if (!v.title) return 'Say what the reminder is for.';
          if (isNaN(ts)) return 'Pick a date and time.';
          FM.update(function (s) { s.reminders.push({ id: FM.uid(), title: v.title, when: ts, forWho: v.forWho, done: false }); });
        }
      });
    },
    remdone: function (d) { FM.update(function (s) { var r = s.reminders.filter(function (x) { return x.id === d.id; })[0]; if (r) r.done = true; }); toast('Reminder done.'); },
    pindone: function (d) { FM.update(function (s) { var p = s.pins.filter(function (x) { return x.id === d.id; })[0]; if (p) p.done = true; }); },
    household: function () {
      openForm({
        title: FM.sync.code() ? 'Household code' : 'Sync with your partner', submit: 'Connect',
        fields: [{ name: 'code', label: 'Household code', value: FM.sync.code() || '', hint: 'Both of you enter the same code, 6 or more characters. Anyone with the code can see and edit your data, so make it something only you two know.' }],
        onSubmit: function (v) {
          if (v.code.length < 6) return 'Use at least 6 characters.';
          FM.sync.connect(v.code).then(function (r) { seedSeen(); toast(r === 'joined' ? 'Joined. Your shared data is loaded.' : 'Household created. Enter the same code on your partner\u2019s device.'); render(); })
            .catch(function (e) { toast('Could not connect: ' + e.message); });
        }
      });
    },
    leave: function () { FM.sync.disconnect(); toast('Sync is off. Data stays on this device.'); },
    rename: function () {
      var p = S().people;
      openForm({
        title: 'Rename people', fields: [{ name: 'J', label: 'First person', value: p.J.name }, { name: 'P', label: 'Second person', value: p.P.name }],
        onSubmit: function (v) { if (!v.J || !v.P) return 'Both names are needed.'; FM.update(function (s) { s.people.J.name = v.J; s.people.P.name = v.P; }); }
      });
    },
    notify: function () { enablePush(); },
    export: function () {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([FM.exportJSON()], { type: 'application/json' }));
      a.download = 'family-matters-' + FM.dayKey() + '.json';
      document.body.appendChild(a); a.click(); a.remove();
    },
    reset: function () { if (confirm('Reset everything to the demo data?')) { FM.reset(); seenCps = {}; seedSeen(); toast('Demo data restored.'); } }
  };

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]');
    if (!t || !actions[t.dataset.act]) return;
    e.preventDefault();
    actions[t.dataset.act](t.dataset, t);
  });
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('[data-form]');
    if (!f) return;
    e.preventDefault();
    var name = f.elements.name && f.elements.name.value.trim(), text = f.elements.text && f.elements.text.value.trim();
    if (f.dataset.form === 'additem' && name) {
      FM.update(function (s) { var l = s.lists.filter(function (x) { return x.id === ui.listId; })[0]; if (l) l.items.push({ id: FM.uid(), name: name, by: me(), claimedBy: null, done: false, doneBy: null }); });
      var el = document.getElementById('newitem'); if (el) el.focus();
    }
    if (f.dataset.form === 'addnote' && text) {
      var pin = f.elements.pin.checked;
      FM.update(function (s) {
        if (pin) s.pins.push({ id: FM.uid(), by: me(), label: 'When you get home', text: text, ts: Date.now(), done: false });
        else s.notes.push({ id: FM.uid(), by: me(), text: text, ts: Date.now() });
      });
      var n = document.getElementById('newnote'); if (n) n.focus();
    }
  });

  /* ---------- live clock ---------- */
  var lastSig = '';
  function seedSeen() {
    var now = Date.now();
    liveTimers().forEach(function (t) { cpState(t, now).forEach(function (c) { if (c.reached) seenCps[t.id + ':' + c.min] = true; }); });
  }
  function tick() {
    var now = Date.now();
    liveTimers().forEach(function (t) {
      cpState(t, now).forEach(function (c) {
        var k = t.id + ':' + c.min;
        if (c.reached && !seenCps[k]) { seenCps[k] = true; alertCp(t, c); }
      });
      var rem = t.end - now;
      document.querySelectorAll('[data-cd="' + t.id + '"]').forEach(function (el) { el.textContent = clock(rem); });
      var nx = nextCp(t, now);
      var pill = document.querySelector('[data-next-pill="' + t.id + '"]');
      if (pill && nx) pill.textContent = 'In ' + nx.mins + ' min';
      var tp = document.querySelector('[data-today-next="' + t.id + '"]');
      if (tp && nx && rem > 0) tp.textContent = 'Next: ' + nx.label.charAt(0).toLowerCase() + nx.label.slice(1) + ' in ' + nx.mins + ' min';
      var f = document.querySelector('[data-fill="' + t.id + '"]');
      if (f) f.style.width = Math.min(100, Math.max(0, (now - t.start) / (t.end - t.start) * 100)) + '%';
    });
    var fired = {};
    try { fired = JSON.parse(localStorage.getItem('fm:fired') || '{}'); } catch (e) { fired = {}; }
    var dirty = false;
    S().reminders.forEach(function (r) {
      if (r.done || fired[r.id] || r.when > now || now - r.when > 6 * 3600000) return;
      if (r.forWho !== 'both' && r.forWho !== me()) return;
      fired[r.id] = 1; dirty = true;
      var msg = 'Reminder: ' + r.title;
      toast(msg);
      try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Family Matters', { body: msg }); } catch (e) { /* ignore */ }
    });
    if (dirty) { try { localStorage.setItem('fm:fired', JSON.stringify(fired)); } catch (e) { /* ignore */ } }
    var sg = sig(now);
    if (sg !== lastSig && !dlg.open && (route() === 'timers' || route() === 'today')) render();
    else lastSig = sg;
  }

  FM.subscribe(function () { if (dlg.open && document.getElementById('dlgform')) { renderSide(); return; } render(); });
  window.addEventListener('hashchange', function () { render(); viewEl.focus({ preventScroll: true }); window.scrollTo(0, 0); });
  dlg.addEventListener('close', render);
  seedSeen();
  render();
  setInterval(tick, 1000);
  FM.sync.init().then(function (r) { if (r === 'needs-code') actions.household(); render(); });
  window.__FM_TEST = { actions: actions };
})();
