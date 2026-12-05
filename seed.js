/* Sample block from the visual prototype. Used only when no program is stored yet. */
(function (root) {
  'use strict';

  function strengthDay(focus, ex) {
    return { focus: focus, ex: ex, iv: null };
  }
  function lift(name, sets) {
    return { name: name, sets: sets, ovr: null };
  }

  function seedProgram() {
    const base = [
      strengthDay('Squat', [
        lift('Back squat', [[5, 100], [5, 100], [5, 100], [5, 100]]),
        lift('Romanian deadlift', [[8, 80], [8, 80], [8, 80]]),
      ]),
      strengthDay('Bench and press', [
        lift('Bench press', [[5, 80], [5, 80], [5, 80]]),
        lift('Overhead press', [[6, 40], [6, 40], [6, 40]]),
        lift('Barbell row', [[8, 65], [8, 65], [8, 65]]),
      ]),
      { focus: 'Row intervals', ex: [], iv: { name: 'Row intervals', items: [
        { name: 'Rowing machine', work: 40, rest: 20, rounds: 8 },
        { name: 'Ski erg', work: 30, rest: 30, rounds: 6 },
      ] } },
    ];
    const starts = ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21'];
    const weeks = starts.map(function (start, i) {
      const days = JSON.parse(JSON.stringify(base));
      const deload = i === 3;
      const picked = deload ? [days[0], days[2]] : days;
      picked.forEach(function (d, j) { d.date = root.StrengthLog.isoPlus(start, j); });
      const wk = { n: i + 1, start: start, deload: deload, days: picked };
      root.StrengthLog.renumber(wk);
      return wk;
    });
    return {
      kind: 'program',
      version: 1,
      name: 'Base Strength',
      block: { start: '2026-11-30', end: '2026-12-27' },
      def: { min: 5, max: 8, inc: 2.5 },
      weeks: weeks,
      comments: [],
    };
  }

  root.StrengthLogSeed = { seedProgram: seedProgram };
})(typeof globalThis !== 'undefined' ? globalThis : this);
