(function () {
  'use strict';
  var L = window.StrengthLog;
  var KEY = 'strengthlog.v1';
  var SESSION_KEY = 'strengthlog.session'; // tab-scoped login: survives reload, cleared when the tab closes
  var NAV = [['program', 'Program'], ['train', 'Train'], ['log', 'Log'], ['progress', 'Progress'], ['transfer', 'Transfer']];

  var S = load();
  var content = document.getElementById('content');

  /* ---------- state ---------- */
  function load() {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) { saved = null; }
    if (saved && saved.program) return Object.assign(defaults(), saved);
    return defaults();
  }
  function defaults() {
    return { role: null, name: '', view: 'program', week: 1, day: 0, open: { 1: true }, chart: null, pick: null, logs: [], train: null, program: null };
  }
  // Role is never stored: every page load starts at the login screen.
  function save() {
    localStorage.setItem(KEY, JSON.stringify({ program: S.program, logs: S.logs, train: S.train, week: S.week, day: S.day }));
  }

  /* ---------- helpers ---------- */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(l) { return (Math.round(l * 100) / 100) + ' kg'; }
  function clock(t) { return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }
  // Local calendar date. toISOString() is UTC, which shows yesterday before 07:00 in Thailand.
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function weekCount() { return S.program.weeks.length; }
  function curWeek() { return S.program.weeks[S.week - 1]; }
  function curDay() {
    var ds = curWeek().days;
    if (S.day >= ds.length) S.day = ds.length - 1;
    return ds[S.day];
  }
  function allExerciseNames() {
    var seen = {};
    S.program.weeks.forEach(function (w) { w.days.forEach(function (d) { d.ex.forEach(function (e) { seen[e.name] = true; }); }); });
    return Object.keys(seen);
  }
  var toastT;
  function toast(m) {
    var el = document.getElementById('toast');
    el.textContent = m; el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }
  function download(name, text) {
    var url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    var a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function pickFile(accept, cb) {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept;
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      f.text().then(cb).catch(function (err) { toast(err.message); });
    };
    inp.click();
  }

  /* ---------- nav / role ---------- */
  function renderNav() {
    document.getElementById('nav').innerHTML = NAV.map(function (n) {
      return '<button class="nav-item' + (S.view === n[0] ? ' active' : '') + '" data-view="' + n[0] + '">' + n[1] + '</button>';
    }).join('');
    document.getElementById('role-badge').textContent = S.role === 'coach' ? 'Coach' : 'Athlete';
    document.getElementById('user-name').textContent = S.name || '';
  }

  /* ---------- program ---------- */
  function dayActions(wk) {
    var p = S.pick && S.pick.wk === wk.n ? S.pick : null;
    var h = '<div class="dayacts"><div class="row"><button class="btn small" data-pick="' + wk.n + ':add">+ Add day</button><button class="btn small" data-pick="' + wk.n + ':rm">Remove day</button></div>';
    if (p && p.mode === 'add') h += '<div class="pick"><span>Add which kind of day to Week ' + wk.n + '?</span><button class="btn small" data-addday="' + wk.n + ':ex">Strength day</button><button class="btn small" data-addday="' + wk.n + ':iv">Interval day</button><button class="btn small" data-pick="x">Cancel</button></div>';
    if (p && p.mode === 'rm' && p.target == null) h += '<div class="pick"><span>Remove which day from Week ' + wk.n + '?</span>' + wk.days.map(function (dd, i) { return '<button class="btn small" data-rmpick="' + wk.n + ':' + i + '">' + dd.name + ' · ' + esc(dd.focus) + '</button>'; }).join('') + '<button class="btn small" data-pick="x">Cancel</button></div>';
    if (p && p.mode === 'rm' && p.target != null) h += '<div class="pick"><span>Remove ' + wk.days[p.target].name + ' (' + esc(wk.days[p.target].focus) + ') from Week ' + wk.n + '? Its exercises go with it.</span><button class="btn small danger" data-rmconfirm="1">Yes, remove day</button><button class="btn small" data-pick="x">Cancel</button></div>';
    return h + '</div>';
  }

  function programView() {
    var coach = S.role === 'coach', d = curDay(), w = curWeek(), def = S.program.def;
    var tree = S.program.weeks.map(function (wk) {
      var open = S.open[wk.n];
      return '<button class="week-row' + (open ? ' open' : '') + '" data-wk="' + wk.n + '"><span class="chev"></span><span class="wk">Week ' + wk.n + '</span><span class="wk-meta">' + (L.fmtWeekStart(wk.start) || wk.start) + (wk.deload ? ' · deload' : '') + '</span></button>' +
        (open ? '<div class="day-list">' + wk.days.map(function (dd, i) {
          return '<button class="day-row' + (S.week === wk.n && S.day === i ? ' selected' : '') + '" data-w="' + wk.n + '" data-d="' + i + '"><span class="dnum">' + (L.fmtDate(dd.date) || dd.name) + '</span><span class="dfocus">' + esc(dd.focus) + '</span></button>';
        }).join('') + (coach ? dayActions(wk) : '<div class="daycount"><span>Days this week</span><b>' + wk.days.length + '</b></div>') + '</div>' : '');
    }).join('');

    var exs = d.ex.map(function (ex, ei) {
      var r = L.ruleFor(ex, def);
      return '<div class="ex-card"><div class="ex-top"><input class="ex-name-input" value="' + esc(ex.name) + '" aria-label="Exercise name" data-exname="' + ei + '"' + (coach ? '' : ' readonly') + '>' +
        (ex.ovr ? '<span class="badge-ovr">override</span>' : '') +
        '<span class="ex-meta">' + ex.sets.length + ' × ' + ex.sets[0][0] + ' · ' + fmt(ex.sets[0][1]) + '</span>' +
        (coach ? '<button class="x-btn" data-rmex="' + ei + '" aria-label="Remove exercise">✕</button>' : '') + '</div>' +
        '<table class="set-table"><thead><tr><th>Set</th><th>Reps</th><th>Load kg</th><th></th></tr></thead><tbody>' +
        ex.sets.map(function (s, si) {
          return '<tr><td><span class="set-num">' + (si + 1) + '</span></td><td><input class="num-input" type="number" value="' + s[0] + '" data-e="' + ei + '" data-s="' + si + '" data-f="0"' + (coach ? '' : ' readonly') + '></td><td><input class="num-input" type="number" step="0.5" value="' + s[1] + '" data-e="' + ei + '" data-s="' + si + '" data-f="1"' + (coach ? '' : ' readonly') + '></td><td></td></tr>';
        }).join('') + '</tbody></table>' +
        (coach ? '<button class="add-set" data-addset="' + ei + '">+ Add set</button>' : '') +
        '<div class="ovr' + (ex.ovr ? ' on' : '') + '">' +
        (coach ? '<label><input type="checkbox" data-ovr="' + ei + '"' + (ex.ovr ? ' checked' : '') + '> Override the global default for this exercise</label>' : '') +
        (ex.ovr ? 'Reps <input class="num-input" type="number" value="' + r.min + '" data-ov="' + ei + '" data-k="min"> to <input class="num-input" type="number" value="' + r.max + '" data-ov="' + ei + '" data-k="max"> · add <input class="num-input" type="number" step="0.25" value="' + r.inc + '" data-ov="' + ei + '" data-k="inc"> kg'
          : 'Uses default: ' + def.min + ' to ' + def.max + ' reps, +' + def.inc + ' kg') + '</div></div>';
    }).join('');

    var iv = d.iv ? '<div class="iv-card"><div><div class="tag">Conditioning · interval block</div><div style="font-weight:600;margin-top:2px">' + esc(d.iv.name) + '</div></div>' +
      '<span class="ex-meta">logged as one block, not set rows</span>' +
      '<div class="iv-list"><div class="tag">Exercises in this block · each has its own work, rest and rounds</div>' +
      d.iv.items.map(function (it, ii) {
        return '<div class="iv-ex"><div class="iv-row"><span class="set-num">' + (ii + 1) + '</span><input class="ex-name-input" value="' + esc(it.name) + '" data-ivname="' + ii + '" aria-label="Interval exercise name"' + (coach ? '' : ' readonly') + '>' + (coach ? '<button class="x-btn" data-rmivex="' + ii + '" aria-label="Remove exercise">✕</button>' : '') + '</div>' +
          '<div class="iv-nums">' + [['work', 'Work (s)'], ['rest', 'Rest (s)'], ['rounds', 'Rounds']].map(function (f) {
            return '<label>' + f[1] + '<input class="num-input" type="number" inputmode="numeric" value="' + it[f[0]] + '" data-ivf="' + ii + ':' + f[0] + '"' + (coach ? '' : ' readonly') + '></label>';
          }).join('') + '</div></div>';
      }).join('') +
      (coach ? '<button class="add-ex" data-addivex>+ Add exercise to block</button>' : '') + '</div></div>' : '';

    var head = '<div class="page-head"><div><div class="eyebrow">Program</div><h1>' + esc(S.program.name) + ' <span class="h1-muted">· v' + S.program.version + '</span></h1><div class="sub">' + S.program.weeks.length + ' weeks · ' + S.program.block.start + ' to ' + S.program.block.end + '</div></div>' +
      '<div class="head-actions">' + (coach ? '<button class="btn" data-go="transfer">Export program file…</button>' : '<span class="chip ok">Program v' + S.program.version + ' from coach file</span>') + '</div></div>';
    var banner = coach ? '' : '<div class="banner">Read only here. The coach writes the program and sends it as a file. <button class="btn small" data-go="transfer">Import newer file</button></div>';
    var rule = '<div class="prog-rule"><strong>Progression default</strong>' +
      '<label>Rep range <input class="num-input" type="number" value="' + def.min + '" data-def="min"' + (coach ? '' : ' disabled') + '> to <input class="num-input" type="number" value="' + def.max + '" data-def="max"' + (coach ? '' : ' disabled') + '></label>' +
      '<label>Add <input class="num-input" type="number" step="0.25" value="' + def.inc + '" data-def="inc"' + (coach ? '' : ' disabled') + '> kg when every set hits the top</label>' +
      '<span class="ex-meta" style="margin-left:auto">Every exercise inherits this unless overridden</span></div>';
    var placebar = coach ? '<div class="placebar"><label>Day label <input class="txt-input" value="' + esc(d.focus) + '" data-focus aria-label="Day label"></label><span class="pb-btns"><button class="btn small" data-mv="-1"' + (S.day === 0 ? ' disabled' : '') + '>Move earlier</button><button class="btn small" data-mv="1"' + (S.day === w.days.length - 1 ? ' disabled' : '') + '>Move later</button></span></div>' : '';
    var editor = '<div class="panel editor' + (coach ? '' : ' is-readonly') + '"><div class="editor-head"><div><div class="editor-title">Week ' + w.n + ' · ' + d.name + ' <span class="muted">- ' + esc(d.focus) + '</span></div>' +
      '<div class="editor-meta">' + (d.iv ? 'Interval day · ' : d.ex.length + ' exercises · ') + 'day ' + (S.day + 1) + ' of ' + w.days.length + ' · ' + (coach ? '<input type="date" class="txt-input" style="width:auto;display:inline-block;padding:2px 6px;min-height:0" value="' + esc(d.date || today()) + '" data-dday aria-label="Day date">' : (L.fmtDate(d.date) || 'no date')) + '</div></div>' +
      '<div class="head-actions">' + (coach ? '' : '<button class="btn small primary" data-go="train">Train this day</button>') + '</div></div>' +
      placebar + exs + iv + (coach && !d.iv ? '<button class="add-ex" data-addex>+ Add exercise</button>' : '') + '</div>';

    return head + banner + rule + '<div class="program-grid"><div class="panel tree-panel"><div class="panel-head"><span>Weeks</span><span class="count">' + S.program.weeks.length + ' weeks</span></div>' + tree + '</div>' + editor + '</div>';
  }

  /* ---------- train ---------- */
  function startDraft(tr) {
    var it = tr.items[tr.cur];
    if (!it || it.t !== 'ex') { tr.draft = null; return; }
    var s = L.suggestLoad(it.ex, S.program.def, L.lastResultFor(S.logs, it.ex.name));
    tr.draft = { reps: L.ruleFor(it.ex, S.program.def).max, load: s.load, rpe: 8 };
  }
  function newTrain() {
    var d = curDay(), items = d.ex.map(function (ex) { return { t: 'ex', ex: ex }; });
    if (d.iv) items.push({ t: 'iv', iv: d.iv });
    var tr = { week: S.week, day: S.day, dayName: d.name, focus: d.focus, items: items, cur: 0, logged: items.map(function () { return []; }), rest: null, ivs: null, notes: {}, done: false };
    startDraft(tr);
    return tr;
  }
  function trainView() {
    var tr = S.train;
    var steps = tr.items.map(function (it, i) {
      var name = it.t === 'ex' ? it.ex.name : it.iv.name;
      var tot = it.t === 'ex' ? it.ex.sets.length : L.intervalPlan(it.iv).filter(function (p) { return p.type === 'work'; }).length;
      var n = tr.logged[i].length, done = n >= tot;
      return '<button class="step' + (i === tr.cur ? ' cur' : '') + (done ? ' done' : '') + '" data-step="' + i + '"><span class="n">' + (done ? '✓' : i + 1) + '</span>' + esc(name) + '<span class="s">' + n + '/' + tot + '</span></button>';
    }).join('');
    var main;
    if (tr.done) main = '<div class="panel focus"><h2>Session saved</h2><div class="tgt">Stored on this phone. Send the log to your coach as a file.</div><div class="logged" style="margin-top:14px"><span class="chip ok">Autosaved</span></div><div style="margin-top:16px;display:flex;gap:8px"><button class="btn primary" data-go="transfer">Export log file…</button><button class="btn" data-go="log">View in Log</button></div></div>';
    else main = tr.items[tr.cur].t === 'ex' ? exFocus(tr) : ivFocus(tr);
    return '<div class="page-head"><div><div class="eyebrow">Session</div><h1>Week ' + tr.week + ' · ' + tr.dayName + ' <span class="h1-muted">- ' + esc(tr.focus) + '</span></h1><div class="sub">one exercise at a time</div></div><span class="autosave">Autosaved · survives a locked phone or a closed tab</span></div>' +
      '<div class="flow"><div class="panel steps"><div class="panel-head"><span>This session</span></div>' + steps + '</div>' + main + '</div>';
  }
  function exFocus(tr) {
    var it = tr.items[tr.cur], ex = it.ex, n = tr.logged[tr.cur].length, r = L.ruleFor(ex, S.program.def), dr = tr.draft, total = ex.sets.length;
    var all = n >= total, s = L.suggestLoad(ex, S.program.def, L.lastResultFor(S.logs, ex.name));
    var rest = tr.rest !== null ? '<div class="rest"><div><div class="t" id="rest-t">' + clock(tr.rest) + '</div><div class="l">Rest · starts by itself after each set</div></div><button class="btn small" data-rest="15">+15 s</button><button class="btn small" data-rest="skip" style="margin-left:0">Skip</button></div>' : '';
    var next = tr.cur < tr.items.length - 1;
    return '<div class="panel focus"><div class="ex-meta" style="text-align:left">Exercise ' + (tr.cur + 1) + ' of ' + tr.items.length + '</div><h2>' + esc(ex.name) + '</h2>' +
      '<div class="tgt">' + (all ? 'All ' + total + ' sets logged' : 'Set ' + (n + 1) + ' of ' + total) + ' · target ' + r.min + ' to ' + r.max + ' reps' + (ex.ovr ? ' (exercise override)' : ' (global default)') + '</div>' +
      '<div class="suggest">Suggested ' + fmt(s.load) + ' · ' + esc(s.reason) + (dr && dr.load !== s.load ? ' <button data-act="usesug">use</button>' : '') + '</div>' +
      (all ? '' : '<div class="big-row"><div class="stepper"><div class="lbl">Reps</div><div class="val">' + dr.reps + '</div><div class="pm"><button data-adj="reps:-1" aria-label="Fewer reps">−</button><button data-adj="reps:1" aria-label="More reps">+</button></div></div>' +
        '<div class="stepper"><div class="lbl">Load kg</div><div class="val">' + dr.load + '</div><div class="pm"><button data-adj="load:-2.5" aria-label="Lighter">−</button><button data-adj="load:2.5" aria-label="Heavier">+</button></div></div></div>' +
        '<div class="rpe">RPE ' + [6, 7, 8, 9, 10].map(function (v) { return '<button data-rpe="' + v + '" class="' + (dr.rpe === v ? 'on' : '') + '">' + v + '</button>'; }).join('') + '</div><button class="log-big" data-act="logset">Log set ' + (n + 1) + '</button>') +
      rest +
      '<div class="logged">' + tr.logged[tr.cur].map(function (x, i) { return '<span class="chip ok">Set ' + (i + 1) + ' · ' + x.reps + ' × ' + fmt(x.load) + ' · RPE ' + x.rpe + '</span>'; }).join('') + '</div>' +
      '<input class="ex-note" data-exnote value="' + esc(tr.notes[tr.cur] || '') + '" placeholder="Note this exercise: how it felt, niggles">' +
      '<div style="margin-top:16px;display:flex;gap:8px;justify-content:flex-end">' + (next ? '<button class="btn' + (all ? ' primary' : '') + '" data-act="next">Next exercise →</button>' : '<button class="btn primary" data-act="finish">Finish session</button>') + '</div></div>';
  }
  function ivFocus(tr) {
    var iv = tr.items[tr.cur].iv, plan = L.intervalPlan(iv), st = tr.ivs;
    var cur = st && st.idx < plan.length ? plan[st.idx] : null;
    var finished = st && !cur;
    var list = iv.items.map(function (x, i) {
      return '<div class="iv-sum' + (cur && cur.name === x.name ? ' on' : '') + '"><b>' + (i + 1) + '. ' + esc(x.name) + '</b><span>' + x.work + ' s work · ' + x.rest + ' s rest · ' + x.rounds + ' rounds</span></div>';
    }).join('');
    var label = !st ? 'Ready' : finished ? 'Done' : cur.type === 'work' ? 'Work' : 'Rest';
    var first = plan[0] || { name: iv.items[0].name, secs: 0 };
    var phaseName = !st ? 'Ready · ' + first.name : finished ? 'Block complete' : label + ' · ' + cur.name + ' · round ' + cur.round + ' of ' + cur.rounds;
    var secs = !st ? first.secs : finished ? 0 : st.t;
    var cls = cur ? cur.type : '';
    var logged = tr.logged[tr.cur].length, total = plan.filter(function (p) { return p.type === 'work'; }).length;
    var btns = !st ? '<button class="log-big" data-act="ivstart">Start block</button>' : finished ? '<button class="log-big" data-act="finish">Finish session</button>' : '<button class="btn" data-act="ivskip" style="flex:1;height:48px">Skip phase</button>';
    return '<div class="panel focus"><div class="ex-meta" style="text-align:left">Conditioning · interval block</div><h2>' + esc(iv.name) + '</h2><div class="tgt">Each exercise has its own work, rest and rounds.</div><div class="iv-sums">' + list + '</div>' +
      '<div class="phase ' + cls + '" id="phase"><div class="p" id="phase-p">' + esc(phaseName) + '</div><div class="t" id="phase-t">' + clock(secs) + '</div></div>' +
      '<div style="display:flex;gap:8px">' + btns + '</div>' +
      '<div class="logged"><span class="chip">' + logged + ' of ' + total + ' rounds logged as one block</span></div></div>';
  }

  // Interval plan advances on the timer; logs one entry per completed work phase.
  function ivEnterPhase(tr) {
    var plan = L.intervalPlan(tr.items[tr.cur].iv), st = tr.ivs;
    if (st.idx >= plan.length) return;
    st.t = plan[st.idx].secs;
  }
  function ivAdvance(tr) {
    var plan = L.intervalPlan(tr.items[tr.cur].iv), st = tr.ivs, p = plan[st.idx];
    if (p.type === 'work') tr.logged[tr.cur].push({ name: p.name, work: p.secs, rest: nextRest(plan, st.idx) });
    st.idx++;
    if (st.idx < plan.length) ivEnterPhase(tr);
  }
  function nextRest(plan, i) {
    var j = i + 1;
    return j < plan.length && plan[j].type === 'rest' ? plan[j].secs : 0;
  }

  // Runs every second. Updates text in place; re-renders only on phase change, so inputs keep focus.
  function tick() {
    var tr = S.train;
    if (!tr || tr.done || S.view !== 'train') return;
    if (tr.rest !== null) {
      tr.rest--;
      if (tr.rest <= 0) { tr.rest = null; render(); return; }
      var rt = document.getElementById('rest-t'); if (rt) rt.textContent = clock(tr.rest);
    }
    var it = tr.items[tr.cur];
    if (it && it.t === 'iv' && tr.ivs && tr.ivs.idx < L.intervalPlan(it.iv).length) {
      tr.ivs.t--;
      if (tr.ivs.t <= 0) { ivAdvance(tr); save(); render(); return; }
      var pt = document.getElementById('phase-t'); if (pt) pt.textContent = clock(tr.ivs.t);
    }
  }

  /* ---------- log ---------- */
  function logView() {
    var coach = S.role === 'coach';
    var list = S.logs.filter(function (s) { return !coach || s.exported; });
    var waiting = S.logs.length - list.length;
    return '<div class="page-head"><div><div class="eyebrow">' + (coach ? 'Athlete log' : 'My log') + '</div><h1>Logged sessions</h1><div class="sub">' + (coach ? 'Read from the log file the athlete exported. Comments travel back in your next program file.' : 'Comments from your coach arrive with the program file.') + '</div></div>' +
      '<div class="head-actions"><button class="btn" data-go="transfer">' + (coach ? 'Import newer log file…' : 'Export log file…') + '</button></div></div>' +
      (coach && waiting ? '<div class="banner">' + waiting + ' session waiting in the athlete\'s next log file.</div>' : '') +
      '<div class="stack">' + (list.length ? list.slice().reverse().map(function (s) {
        return '<div class="panel log-card"><div class="log-top"><div><div class="log-title">' + esc(s.title) + '</div><div class="editor-meta">' + esc(s.date) + (s.athlete ? ' · ' + esc(s.athlete) : '') + '</div></div>' + (s.exported ? '<span class="chip ok">in log file</span>' : '<span class="chip">not exported yet</span>') + '</div>' +
          '<table class="log-sets"><thead><tr><th>Exercise</th><th>Set</th><th>Reps</th><th>Load</th><th>RPE</th></tr></thead><tbody>' + s.sets.map(function (r) { return '<tr><td>' + esc(r.exercise) + '</td><td>' + r.set + '</td><td>' + r.reps + '</td><td>' + fmt(r.load) + '</td><td>' + r.rpe + '</td></tr>'; }).join('') + '</tbody></table>' +
          (s.intervals.length ? '<div class="log-note">Interval block · ' + s.intervals.length + ' rounds: ' + s.intervals.map(function (x) { return esc(x.exercise) + ' ' + x.work + ' s / ' + x.rest + ' s'; }).join(', ') + '</div>' : '') +
          (s.note ? '<div class="log-note">' + esc(s.note) + '</div>' : '') +
          '<div class="thread">' + s.comments.map(function (c) { return '<div class="cmt"><b>' + esc(c.who) + '</b>' + esc(c.text) + '</div>'; }).join('') +
          (coach ? '<div class="cmt-form"><input data-cin="' + s.id + '" placeholder="Comment on this session"><button class="btn small primary" data-cpost="' + s.id + '">Comment</button></div>' : (s.comments.length ? '' : '<div class="empty">No coach comments yet.</div>')) + '</div></div>';
      }).join('') : '<div class="empty">No sessions in a log file yet.</div>') + '</div>';
  }

  /* ---------- progress ---------- */
  function progressView() {
    var names = allExerciseNames();
    if (!names.length) return '<div class="empty">No exercises in the program yet.</div>';
    if (!S.chart || names.indexOf(S.chart) < 0) S.chart = names[0];
    var data = L.topSetByWeek(S.logs, S.chart, weekCount());
    var W = 640, H = 260, Lm = 44, B = 30, T = 16;
    var vals = data.filter(function (v) { return v !== null; });
    var lo = vals.length ? Math.floor(Math.min.apply(null, vals) / 5) * 5 - 5 : 0;
    var hi = vals.length ? Math.ceil(Math.max.apply(null, vals) / 5) * 5 + 5 : 100;
    function x(i) { return Lm + i * ((W - Lm - 20) / Math.max(1, data.length - 1)); }
    function y(v) { return T + (hi - v) / (hi - lo) * (H - T - B); }
    var svg = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Top set load by week">';
    for (var g = lo; g <= hi; g += 5) svg += '<line x1="' + Lm + '" x2="' + (W - 20) + '" y1="' + y(g) + '" y2="' + y(g) + '" stroke="#eef0f3"/><text x="' + (Lm - 8) + '" y="' + (y(g) + 4) + '" font-size="10" text-anchor="end" fill="#9aa1ac">' + g + '</text>';
    var pts = data.map(function (v, i) { return v === null ? null : x(i) + ',' + y(v); }).filter(Boolean).join(' ');
    svg += '<polyline fill="none" stroke="#3a5bd9" stroke-width="2.5" points="' + pts + '"/>';
    data.forEach(function (v, i) {
      svg += '<text x="' + x(i) + '" y="' + (H - 8) + '" font-size="11" text-anchor="middle" fill="#7a8290">Week ' + (i + 1) + (S.program.weeks[i].deload ? ' (deload)' : '') + '</text>';
      if (v !== null) svg += '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="4.5" fill="#fff" stroke="#3a5bd9" stroke-width="2"/><text x="' + x(i) + '" y="' + (y(v) - 10) + '" font-size="11" text-anchor="middle" fill="#2a2f38">' + v + '</text>';
    });
    svg += '</svg>';
    return '<div class="page-head"><div><div class="eyebrow">Progress</div><h1>Top set load by week</h1><div class="sub">Built from the logged sets in this phone. ' + (S.role === 'coach' ? 'Read from imported log files.' : '') + '</div></div></div>' +
      '<div class="panel chart-wrap"><div class="chart-tabs">' + names.map(function (n) { return '<button data-chart="' + esc(n) + '" class="' + (n === S.chart ? 'on' : '') + '">' + esc(n) + '</button>'; }).join('') + '</div>' +
      (vals.length ? svg : '<div class="empty">No logged sets for this exercise yet.</div>') + '</div>';
  }

  /* ---------- transfer ---------- */
  function transferView() {
    var coach = S.role === 'coach', unexp = S.logs.filter(function (s) { return !s.exported; }).length;
    var pv = S.program.version;
    return '<div class="page-head"><div><div class="eyebrow">Transfer</div><h1>Export and import</h1><div class="sub">No hosted backend, no sign-in, no invite code. Programs and logs move as files you send yourselves.</div></div></div>' +
      '<div class="flowline"><span class="box">Coach writes program</span><span class="arr">→ program file →</span><span class="box">Athlete imports and trains</span><span class="arr">→ log file →</span><span class="box">Coach reads log and comments</span></div>' +
      '<div class="xfer"><div class="panel"><h3>Program file · coach to athlete</h3><p>Weeks, days, exercises, sets, the progression default and overrides, plus the coach\'s comments.</p>' +
      '<div class="file"><div class="ico">JSON</div><div>' + esc(S.program.name.toLowerCase().replace(/\s+/g, '-')) + '.program.json<small>v' + pv + ' · ' + S.program.weeks.length + ' weeks</small></div></div>' +
      (coach ? '<button class="btn primary" data-xfer="exp-prog">Export program file</button>' : '<button class="btn primary" data-xfer="imp-prog">Import program file…</button> <span class="chip">current v' + pv + '</span>') + '</div>' +
      '<div class="panel"><h3>Log file · athlete to coach</h3><p>Every logged session: sets, RPE, interval blocks and notes.</p>' +
      '<div class="file"><div class="ico">JSON</div><div>' + L.logFileName(S.name, today()) + '<small>' + S.logs.length + ' sessions · ' + unexp + ' not exported yet</small></div></div>' +
      (coach ? '<button class="btn primary" data-xfer="imp-log">Import log file…</button>' : '<button class="btn primary" data-xfer="exp-log">Export log file</button><button class="btn" data-xfer="imp-log">Import log file…</button>') + '</div></div>' +
      '<div class="banner" style="margin-top:16px">Data stays on this phone until you send a file. Keep the exported files as a backup.</div>';
  }

  /* ---------- render ---------- */
  var VIEWS = { program: programView, train: function () { return trainView(); }, log: logView, progress: progressView, transfer: transferView };
  function render() {
    if (!S.role) return;
    if (!S.program) {
      document.getElementById('nav').innerHTML = '';
      document.getElementById('crumb-program').textContent = 'No program';
      content.innerHTML = '<div class="panel"><h3>No program yet</h3><p>Import the program file from your coach to start.</p><button class="btn primary" data-xfer="imp-prog">Import program file…</button></div>';
      return save();
    }
    renderNav();
    document.getElementById('crumb-program').textContent = S.program.name + ' · Block 1';
    content.innerHTML = VIEWS[S.view]();
    save();
  }
  // One session at a time. An unfinished session is never replaced; the athlete finishes it first.
  function openTrain() {
    var tr = S.train;
    if (tr && !tr.done) {
      if (tr.week !== S.week || tr.day !== S.day) toast('Finish the session in progress first (Week ' + tr.week + ', ' + tr.dayName + ')');
      return;
    }
    S.train = newTrain();
  }
  function go(v) {
    if (v === 'train') openTrain();
    S.view = v;
    render(); window.scrollTo(0, 0);
  }

  /* ---------- events ---------- */
  document.getElementById('nav').addEventListener('click', function (e) { var b = e.target.closest('[data-view]'); if (b) go(b.dataset.view); });
  function showLogin(msg) {
    document.getElementById('app').hidden = true;
    document.getElementById('login').hidden = false;
    document.getElementById('login-error').textContent = msg || '';
    document.getElementById('code').value = '';
    document.getElementById('code').focus();
  }
  function enterApp(info) {
    S.role = info.role; S.name = info.name; S.view = 'program';
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ role: info.role, name: info.name }));
    document.getElementById('login').hidden = true;
    document.getElementById('app').hidden = false;
    render();
  }
  document.getElementById('login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    window.StrengthAccess.readCode(document.getElementById('code').value).then(function (info) {
      if (info) enterApp(info);
      else showLogin('Wrong code.');
    });
  });
  document.getElementById('logout').addEventListener('click', function () {
    S.role = null; S.name = ''; sessionStorage.removeItem(SESSION_KEY); showLogin('');
  });

  function transferAction(k) {
    if (k === 'exp-prog') {
      S.program.version = (S.program.version || 1) + 1;
      var out = Object.assign({}, S.program, { kind: 'program' });
      download(S.program.name.toLowerCase().replace(/\s+/g, '-') + '.program.json', JSON.stringify(out, null, 2));
      S.program.comments = [];
      toast('Saved program v' + S.program.version + '. Send it to your athlete.');
    }
    if (k === 'imp-prog') {
      pickFile('.json,application/json', function (text) {
        var p = L.parseProgram(text);
        L.mergeComments(S.logs, p.comments || []);
        S.program = Object.assign({}, p, { comments: [] });
        S.week = 1; S.day = 0; S.open = { 1: true };
        toast('Imported program v' + S.program.version);
        render();
      });
      return;
    }
    if (k === 'exp-log') {
      S.logs.forEach(function (s) { s.exported = true; });
      download(L.logFileName(S.name, today()), JSON.stringify({ kind: 'log', sessions: S.logs }, null, 2));
      toast('Saved athlete log. Send it to your coach.');
    }
    if (k === 'imp-log') {
      pickFile('.json,application/json', function (text) {
        var l = L.parseLog(text), added = 0;
        l.sessions.forEach(function (s) {
          if (!S.logs.some(function (x) { return x.id === s.id; })) { S.logs.push(Object.assign({}, s, { exported: true, comments: s.comments || [] })); added++; }
        });
        toast('Imported ' + added + ' new session' + (added === 1 ? '' : 's'));
        render();
      });
      return;
    }
    render();
  }

  content.addEventListener('click', function (e) {
    var t = e.target, b;
    var q = function (sel) { return t.closest(sel); };
    if ((b = q('[data-go]'))) return go(b.dataset.go);
    if ((b = q('[data-wk]'))) { var n = +b.dataset.wk; S.open[n] = !S.open[n]; return render(); }
    if ((b = q('[data-d]'))) { S.week = +b.dataset.w; S.day = +b.dataset.d; S.open[S.week] = true; return render(); }
    if ((b = q('[data-pick]'))) { var pk = b.dataset.pick.split(':'); S.pick = pk[0] === 'x' ? null : { wk: +pk[0], mode: pk[1], target: null }; if (S.pick) S.open[S.pick.wk] = true; return render(); }
    if ((b = q('[data-rmpick]'))) { var rp = b.dataset.rmpick.split(':'); S.pick = { wk: +rp[0], mode: 'rm', target: +rp[1] }; return render(); }
    if (q('[data-rmconfirm]')) {
      var wk = S.program.weeks[S.pick.wk - 1];
      try { L.removeDay(wk, S.pick.target); } catch (err) { toast(err.message); }
      S.pick = null; S.week = wk.n; S.day = Math.min(S.day, wk.days.length - 1);
      return render();
    }
    if ((b = q('[data-addday]'))) {
      var ad = b.dataset.addday.split(':'), wk2 = S.program.weeks[+ad[0] - 1];
      L.addDay(wk2, ad[1] === 'iv' ? 'interval' : 'strength', today());
      S.pick = null; S.week = wk2.n; S.day = wk2.days.length - 1; S.open[wk2.n] = true;
      return render();
    }
    if ((b = q('[data-mv]'))) {
      var wk3 = curWeek();
      if (L.moveDay(wk3, S.day, +b.dataset.mv)) { S.day += +b.dataset.mv; toast('Moved to day ' + (S.day + 1)); }
      return render();
    }
    if (q('[data-addex]')) { curDay().ex.push({ name: 'New exercise', sets: [[8, 20], [8, 20], [8, 20]], ovr: null }); return render(); }
    if (q('[data-addivex]')) { curDay().iv.items.push({ name: 'New exercise', work: 30, rest: 30, rounds: 6 }); return render(); }
    if ((b = q('[data-rmivex]'))) {
      if (curDay().iv.items.length > 1) { curDay().iv.items.splice(+b.dataset.rmivex, 1); return render(); }
      return toast('An interval day needs at least one exercise');
    }
    if ((b = q('[data-rmex]'))) {
      if (curDay().ex.length > 1) { curDay().ex.splice(+b.dataset.rmex, 1); return render(); }
      return toast('A day needs at least one exercise');
    }
    if ((b = q('[data-addset]'))) { var ex = curDay().ex[+b.dataset.addset], last = ex.sets[ex.sets.length - 1]; ex.sets.push([last[0], last[1]]); return render(); }
    if ((b = q('[data-ovr]'))) { var ex2 = curDay().ex[+b.dataset.ovr]; ex2.ovr = b.checked ? Object.assign({}, S.program.def) : null; return render(); }
    if ((b = q('[data-chart]'))) { S.chart = b.dataset.chart; return render(); }
    if ((b = q('[data-cpost]'))) {
      var id = b.dataset.cpost, inp = content.querySelector('[data-cin="' + id + '"]');
      var text = inp ? inp.value.trim() : '';
      if (!text) return;
      var sess = S.logs.filter(function (s) { return s.id === id; })[0];
      sess.comments.push({ who: 'Coach', text: text });
      S.program.comments = (S.program.comments || []).concat([{ sessionId: id, text: text }]);
      toast('Comment saved. It goes out in your next program file.');
      return render();
    }
    if ((b = q('[data-xfer]'))) return transferAction(b.dataset.xfer);

    /* train */
    var tr = S.train;
    if (!tr) return;
    if ((b = q('[data-step]'))) { tr.cur = +b.dataset.step; tr.rest = null; tr.ivs = null; startDraft(tr); return render(); }
    if ((b = q('[data-adj]'))) { var a = b.dataset.adj.split(':'); tr.draft[a[0]] = Math.max(0, tr.draft[a[0]] + +a[1]); return render(); }
    if ((b = q('[data-rpe]'))) { tr.draft.rpe = +b.dataset.rpe; return render(); }
    if ((b = q('[data-rest]'))) { if (b.dataset.rest === 'skip') tr.rest = null; else tr.rest += 15; return render(); }
    if ((b = q('[data-act]'))) {
      var act = b.dataset.act, it = tr.items[tr.cur];
      if (act === 'usesug') tr.draft.load = L.suggestLoad(it.ex, S.program.def, L.lastResultFor(S.logs, it.ex.name)).load;
      if (act === 'logset') {
        tr.logged[tr.cur].push({ reps: tr.draft.reps, load: tr.draft.load, rpe: tr.draft.rpe });
        tr.rest = 90;
        startDraft(tr); tr.draft.load = tr.logged[tr.cur][tr.logged[tr.cur].length - 1].load;
      }
      if (act === 'next') { tr.cur++; tr.rest = null; startDraft(tr); }
      if (act === 'ivstart') { tr.ivs = { idx: 0, t: 0 }; ivEnterPhase(tr); }
      if (act === 'ivskip') { if (tr.ivs) ivAdvance(tr); }
      if (act === 'finish') {
        var rec = L.buildSessionRecord(tr, { id: 's' + Date.now(), title: 'Week ' + tr.week + ' · ' + tr.dayName + ' - ' + tr.focus, date: today(), athlete: S.name });
        S.logs.push(rec);
        tr.done = true; tr.rest = null;
        toast('Session saved to this phone');
      }
      return render();
    }
  });

  content.addEventListener('input', function (e) {
    var t = e.target, ds = t.dataset;
    if (t.hasAttribute('data-focus')) { curDay().focus = t.value; return save(); }
    if (ds.def) { S.program.def[ds.def] = +t.value; return save(); }
    if (ds.exname !== undefined) { curDay().ex[+ds.exname].name = t.value; return save(); }
    if (ds.f !== undefined) { curDay().ex[+ds.e].sets[+ds.s][+ds.f] = +t.value; return save(); }
    if (ds.ov) { curDay().ex[+ds.ov].ovr[ds.k] = +t.value; return save(); }
    if (ds.ivname !== undefined) { curDay().iv.items[+ds.ivname].name = t.value; return save(); }
    if (ds.ivf) { var pf = ds.ivf.split(':'); curDay().iv.items[+pf[0]][pf[1]] = Math.max(1, +t.value || 1); return save(); }
    if (t.hasAttribute('data-exnote') && S.train) { S.train.notes[S.train.cur] = t.value; save(); }
  });
  content.addEventListener('change', function (e) {
    var ds = e.target.dataset || {};
    if (ds.dday !== undefined) { curDay().date = e.target.value; return render(); }
    if (ds.def || ds.f !== undefined || ds.ov || ds.ivf || ds.exname !== undefined || ds.ivname !== undefined) { render(); }
  });

  setInterval(tick, 1000);
  var saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch (e) { saved = null; }
  if (saved && (saved.role === 'coach' || saved.role === 'athlete')) enterApp(saved);
  else showLogin('');
})();
