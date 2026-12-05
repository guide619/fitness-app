const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../src/logic.js');

const DEF = { min: 5, max: 8, inc: 2.5 };

test('exercise inherits global rule unless overridden', () => {
  assert.deepEqual(L.ruleFor({ ovr: null }, DEF), DEF);
  const ovr = { min: 3, max: 5, inc: 5 };
  assert.deepEqual(L.ruleFor({ ovr }, DEF), ovr);
});

test('double progression: every set at top of range adds increment', () => {
  const ex = { sets: [[5, 100]] };
  const s = L.suggestLoad(ex, DEF, { load: 100, reps: [8, 8, 8, 8] });
  assert.equal(s.load, 102.5);
  assert.equal(s.up, true);
});

test('double progression: a set below top repeats the load', () => {
  const ex = { sets: [[5, 100]] };
  const s = L.suggestLoad(ex, DEF, { load: 100, reps: [8, 8, 7] });
  assert.equal(s.load, 100);
  assert.equal(s.up, false);
});

test('suggestion falls back to prescribed load with no history', () => {
  const s = L.suggestLoad({ sets: [[8, 60]] }, DEF, null);
  assert.equal(s.load, 60);
  assert.equal(s.up, false);
});

test('override rule changes the top-of-range check', () => {
  const ex = { sets: [[5, 100]], ovr: { min: 3, max: 5, inc: 5 } };
  const s = L.suggestLoad(ex, DEF, { load: 100, reps: [5, 5, 5] });
  assert.equal(s.load, 105);
});

test('lastResultFor reads the most recent session that has the exercise', () => {
  const sessions = [
    { sets: [{ exercise: 'Back squat', reps: 5, load: 90 }] },
    { sets: [{ exercise: 'Bench press', reps: 5, load: 80 }] },
    { sets: [{ exercise: 'Back squat', reps: 8, load: 100 }, { exercise: 'Back squat', reps: 7, load: 100 }] },
  ];
  assert.deepEqual(L.lastResultFor(sessions, 'Back squat'), { load: 100, reps: [8, 7] });
  assert.equal(L.lastResultFor(sessions, 'Deadlift'), null);
});

test('addDay appends a strength or interval day and renumbers by position', () => {
  const wk = { n: 1, days: [{ focus: 'Squat', ex: [], iv: null }] };
  L.addDay(wk, 'interval');
  assert.equal(wk.days.length, 2);
  assert.ok(wk.days[1].iv);
  assert.deepEqual(wk.days.map((d) => d.name), ['Mon', 'Tue']);
});

test('removeDay refuses to empty a week', () => {
  const wk = { n: 1, days: [{ focus: 'A', ex: [{ name: 'x', sets: [[8, 20]], ovr: null }], iv: null }] };
  assert.throws(() => L.removeDay(wk, 0), /at least one/);
});

test('removeDay drops the day and renumbers', () => {
  const wk = { n: 1, days: [{ focus: 'A', ex: [], iv: null }, { focus: 'B', ex: [], iv: null }] };
  L.removeDay(wk, 0);
  assert.equal(wk.days.length, 1);
  assert.equal(wk.days[0].focus, 'B');
  assert.equal(wk.days[0].name, 'Mon');
});

test('moveDay swaps with neighbour and renumbers; edge moves are no-ops', () => {
  const wk = { n: 1, days: [{ focus: 'A' }, { focus: 'B' }] };
  assert.equal(L.moveDay(wk, 0, -1), false);
  assert.equal(L.moveDay(wk, 0, 1), true);
  assert.deepEqual(wk.days.map((d) => d.focus), ['B', 'A']);
  assert.deepEqual(wk.days.map((d) => d.name), ['Mon', 'Tue']);
});

test('intervalPlan: each exercise runs its own work/rest/rounds in order', () => {
  const iv = {
    items: [
      { name: 'Row', work: 40, rest: 20, rounds: 2 },
      { name: 'Ski', work: 30, rest: 30, rounds: 1 },
    ],
  };
  const p = L.intervalPlan(iv);
  assert.deepEqual(
    p.map((x) => [x.type, x.name, x.secs]),
    [
      ['work', 'Row', 40],
      ['rest', 'Row', 20],
      ['work', 'Row', 40],
      ['work', 'Ski', 30],
    ],
  );
});

test('topSetByWeek returns max logged load per week, null when unlogged', () => {
  const logs = [
    { week: 1, sets: [{ exercise: 'Back squat', load: 100 }, { exercise: 'Back squat', load: 95 }] },
    { week: 2, sets: [{ exercise: 'Back squat', load: 102.5 }] },
    { week: 2, sets: [{ exercise: 'Bench press', load: 80 }] },
  ];
  assert.deepEqual(L.topSetByWeek(logs, 'Back squat', 4), [100, 102.5, null, null]);
});

test('parseProgram accepts a valid file and rejects bad shape', () => {
  const good = JSON.stringify({ kind: 'program', def: DEF, weeks: [{ n: 1, days: [{ focus: 'A', ex: [], iv: null }] }] });
  assert.equal(L.parseProgram(good).weeks.length, 1);
  assert.throws(() => L.parseProgram('{"kind":"log"}'), /program/);
  assert.throws(() => L.parseProgram('not json'));
});

test('parseLog accepts a valid log and rejects a program file', () => {
  const good = JSON.stringify({ kind: 'log', sessions: [] });
  assert.deepEqual(L.parseLog(good).sessions, []);
  assert.throws(() => L.parseLog('{"kind":"program","weeks":[]}'), /log/);
});

test('mergeComments attaches coach comments to matching sessions only', () => {
  const sessions = [{ id: 'a', comments: [] }, { id: 'b', comments: [] }];
  L.mergeComments(sessions, [{ sessionId: 'b', text: 'Good' }, { sessionId: 'zz', text: 'orphan' }]);
  assert.deepEqual(sessions[0].comments, []);
  assert.deepEqual(sessions[1].comments, [{ who: 'Coach', text: 'Good' }]);
});

test('buildSessionRecord flattens logged sets and interval rounds', () => {
  const tr = {
    week: 2,
    day: 0,
    items: [{ t: 'ex', ex: { name: 'Back squat' } }, { t: 'iv', iv: { name: 'Row intervals' } }],
    logged: [[{ reps: 8, load: 100, rpe: 8 }], [{ name: 'Rowing', work: 40, rest: 20 }]],
    notes: { 0: 'felt heavy' },
  };
  const s = L.buildSessionRecord(tr, { id: 'x1', title: 'W2 D1', date: '2026-12-05' });
  assert.equal(s.week, 2);
  assert.deepEqual(s.sets, [{ exercise: 'Back squat', set: 1, reps: 8, load: 100, rpe: 8 }]);
  assert.deepEqual(s.intervals, [{ exercise: 'Rowing', work: 40, rest: 20 }]);
  assert.equal(s.note, 'felt heavy');
  assert.equal(s.exported, false);
});

test('buildSessionRecord stores athlete name from meta', () => {
  const tr = { week: 1, day: 0, items: [], logged: [], notes: {} };
  const s = L.buildSessionRecord(tr, { id: 'x2', title: 'W1 D1', date: '2026-12-05', athlete: 'Guide' });
  assert.equal(s.athlete, 'Guide');
});

test('a week holds at most Mon to Sun: an eighth day is refused', () => {
  const wk = { n: 1, days: [1, 2, 3, 4, 5, 6, 7].map((i) => ({ name: 'x', focus: 'f', ex: [] })) };
  assert.throws(() => L.addDay(wk, 'strength'), /Mon to Sun/);
});

test('fmtWeekStart shows day and month', () => {
  assert.equal(L.fmtWeekStart('2026-11-30'), '30 Nov');
  assert.equal(L.fmtWeekStart('not a date'), '');
});

test('fmtDate shows weekday, day and month of a day date', () => {
  assert.equal(L.fmtDate('2026-11-30'), 'Mon 30 Nov');
  assert.equal(L.fmtDate('2026-12-06'), 'Sun 6 Dec');
  assert.equal(L.fmtDate('bad'), '');
});

test('isoPlus moves a date by whole days', () => {
  assert.equal(L.isoPlus('2026-11-30', 2), '2026-12-02');
  assert.equal(L.isoPlus('bad', 1), '');
});

test('addDay gives the new day the date passed in (today by default in the app)', () => {
  const wk = { n: 1, start: '2026-11-30', days: [] };
  L.addDay(wk, 'strength', '2026-12-05');
  L.addDay(wk, 'interval', '2026-12-06');
  assert.deepEqual(wk.days.map((d) => d.date), ['2026-12-05', '2026-12-06']);
});

test('logFileName puts the athlete name and date in the file name', () => {
  assert.equal(L.logFileName('Guide', '2026-12-05'), 'athlete-log-guide-2026-12-05.json');
  assert.equal(L.logFileName('  Somchai  Jai-dee ', '2026-12-05'), 'athlete-log-somchai-jai-dee-2026-12-05.json');
  assert.equal(L.logFileName('', '2026-12-05'), 'athlete-log-2026-12-05.json');
  assert.equal(L.logFileName('สมชาย', '2026-12-05'), 'athlete-log-สมชาย-2026-12-05.json');
});
