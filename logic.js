/* Pure logic for Strength Log. No DOM. Shared by the browser app and node tests. */
(function (root) {
  'use strict';

  function ruleFor(ex, def) {
    return ex.ovr || def;
  }

  // Double progression: every set at top of rep range -> add increment, else repeat load.
  function suggestLoad(ex, def, last) {
    if (!last) return { load: ex.sets[0][1], up: false, reason: 'no history yet' };
    const rule = ruleFor(ex, def);
    const hit = last.reps.every((r) => r >= rule.max);
    return hit
      ? { load: last.load + rule.inc, up: true, reason: 'every set hit ' + rule.max }
      : { load: last.load, up: false, reason: 'not every set reached ' + rule.max + ', repeat the load' };
  }

  // sessions: [{ sets: [{ exercise, reps, load }] }] in time order.
  function lastResultFor(sessions, exercise) {
    for (let i = sessions.length - 1; i >= 0; i--) {
      const rows = sessions[i].sets.filter((s) => s.exercise === exercise);
      if (rows.length) return { load: rows[0].load, reps: rows.map((s) => s.reps) };
    }
    return null;
  }

  // Training days are Monday to Sunday, by position.
  const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // iso: 'YYYY-MM-DD' (date input value). Date math in UTC so the local timezone never shifts the day.
  function parseIso(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  }
  function fmtWeekStart(iso) {
    const d = parseIso(iso);
    return d ? d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] : '';
  }
  // Each training day stores its own date. Only used to fill a default for new days.
  function isoPlus(iso, n) {
    const d = parseIso(iso);
    if (!d) return '';
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function fmtDate(iso) {
    const d = parseIso(iso);
    if (!d) return '';
    return WEEKDAYS[(d.getUTCDay() + 6) % 7] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()];
  }

  // Athlete log file name. Name is slugged for file names; Unicode letters are kept (Thai, etc.).
  function logFileName(name, iso) {
    const slug = String(name || '').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
    return 'athlete-log-' + (slug ? slug + '-' : '') + iso + '.json';
  }

  function renumber(week) {
    week.days.forEach((d, i) => { d.name = WEEKDAYS[i]; });
  }

  // iso: the new day's date (the app passes today).
  function addDay(week, kind, iso) {
    if (week.days.length >= WEEKDAYS.length) throw new Error('A week holds at most Mon to Sun');
    const day = kind === 'interval'
      ? { focus: 'Intervals', ex: [], iv: { name: 'Intervals', items: [{ name: 'New exercise', work: 30, rest: 30, rounds: 6 }] } }
      : { focus: 'New day', ex: [{ name: 'New exercise', sets: [[8, 20], [8, 20], [8, 20]], ovr: null }], iv: null };
    day.date = iso;
    week.days.push(day);
    renumber(week);
    return day;
  }

  function removeDay(week, index) {
    if (week.days.length < 2) throw new Error('A week needs at least one training day');
    week.days.splice(index, 1);
    renumber(week);
  }

  // Returns false when the move is off the edge (no-op).
  function moveDay(week, index, dir) {
    const j = index + dir;
    if (j < 0 || j >= week.days.length) return false;
    const tmp = week.days[index];
    week.days[index] = week.days[j];
    week.days[j] = tmp;
    renumber(week);
    return true;
  }

  // One work/rest entry per round. Like the prototype: no rest after the last round of an exercise.
  function intervalPlan(iv) {
    const plan = [];
    iv.items.forEach((it) => {
      for (let r = 0; r < it.rounds; r++) {
        plan.push({ type: 'work', name: it.name, round: r + 1, rounds: it.rounds, secs: it.work });
        if (r < it.rounds - 1) plan.push({ type: 'rest', name: it.name, round: r + 1, rounds: it.rounds, secs: it.rest });
      }
    });
    return plan;
  }

  // Top logged load per week for one exercise. Index 0 = week 1.
  function topSetByWeek(logs, exercise, weekCount) {
    const out = [];
    for (let w = 1; w <= weekCount; w++) {
      const loads = [];
      logs.filter((l) => l.week === w).forEach((l) =>
        l.sets.forEach((s) => { if (s.exercise === exercise) loads.push(s.load); }));
      out.push(loads.length ? Math.max(...loads) : null);
    }
    return out;
  }

  function parseFile(text, kind) {
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('This file is not valid JSON'); }
    if (!data || data.kind !== kind) throw new Error('Not a ' + kind + ' file');
    return data;
  }

  function parseProgram(text) {
    const p = parseFile(text, 'program');
    if (!Array.isArray(p.weeks) || !p.weeks.length) throw new Error('Program has no weeks');
    p.weeks.forEach((w) => {
      if (!Array.isArray(w.days)) throw new Error('Week ' + w.n + ' has no days');
      w.days.forEach((d) => {
        if (!Array.isArray(d.ex)) throw new Error('Day has no exercise list');
        d.ex.forEach((ex) => {
          if (typeof ex.name !== 'string' || !Array.isArray(ex.sets)) throw new Error('Bad exercise: ' + ex.name);
        });
      });
    });
    return p;
  }

  function parseLog(text) {
    const l = parseFile(text, 'log');
    if (!Array.isArray(l.sessions)) throw new Error('Log has no sessions');
    return l;
  }

  function mergeComments(sessions, comments) {
    comments.forEach((c) => {
      const s = sessions.find((x) => x.id === c.sessionId);
      if (s && !s.comments.some((x) => x.text === c.text)) s.comments.push({ who: 'Coach', text: c.text });
    });
  }

  // tr: { week, day, items, logged, notes } from the Train screen. meta: { id, title, date }.
  function buildSessionRecord(tr, meta) {
    const sets = [];
    const intervals = [];
    tr.items.forEach((it, i) => {
      if (it.t === 'ex') {
        tr.logged[i].forEach((x, si) => sets.push({ exercise: it.ex.name, set: si + 1, reps: x.reps, load: x.load, rpe: x.rpe }));
      } else {
        tr.logged[i].forEach((x) => intervals.push({ exercise: x.name, work: x.work, rest: x.rest }));
      }
    });
    const note = Object.keys(tr.notes).map((k) => tr.notes[k]).filter(Boolean).join(' ');
    return { id: meta.id, title: meta.title, date: meta.date, athlete: meta.athlete || '', week: tr.week, day: tr.day, sets, intervals, note, exported: false, comments: [] };
  }

  const api = { logFileName, fmtWeekStart, fmtDate, isoPlus, renumber, mergeComments, buildSessionRecord, ruleFor, suggestLoad, lastResultFor, addDay, removeDay, moveDay, intervalPlan, topSetByWeek, parseProgram, parseLog };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StrengthLog = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
