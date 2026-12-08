// Series that move together: the statistics. Run: node tests/airlinks/linkstats_test.js
// Every series below is made up for the test (Demo data), never a real measurement.
'use strict';
const path = require('path');
const fs = require('fs');
const L = require(path.join(__dirname, '../../linkstats.js'));
let pass = 0, fail = 0; const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } };
const near = (v, want, tol) => typeof v === 'number' && Math.abs(v - want) <= tol;
const same = (p, q) => JSON.stringify(p) === JSON.stringify(q);
// A small fixed generator (LCG) so "random-looking" test data are the same on every run.
const lcg = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const noise = (seed, n) => { const g = lcg(seed); return Array.from({ length: n }, () => g() - 0.5); };
const day = (i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const days = (vals) => vals.map((v, i) => [day(i), v]);

// the basics
ok(L.mean([1, 2, 3, 4]) === 2.5 && L.mean([]) === null, 'mean, and no mean for an empty list');
ok(near(L.sd([2, 4, 4, 4, 5, 5, 7, 9]), 2.13809, 1e-5) && L.sd([5]) === null && L.sd([]) === null, 'sample sd divides by n - 1; one value has no spread to measure');
ok(same(L.rank([30, 10, 20]), [3, 1, 2]), 'ranks start at 1 for the smallest');
ok(same(L.rank([10, 20, 20, 30]), [1, 2.5, 2.5, 4]) && same(L.rank([7, 7, 7]), [2, 2, 2]), 'equal values share the average rank');
ok(same(L.rank([]), []), 'ranks of nothing are nothing');

// Pearson and Spearman
const X = [1, 2, 3, 4, 5], Y = [2, 4, 5, 4, 5];
ok(near(L.pearson(X, Y), 0.7746, 5e-5), 'hand-computed Pearson: 6 / sqrt(10 * 6) = 0.7746');
ok(near(L.spearman(X, Y), 0.7379, 5e-5), 'hand-computed Spearman with a three-way tie: 7 / sqrt(10 * 9) = 0.7379');
ok(L.pearson(X, [2, 4, 6, 8, 10]) === 1 && L.pearson(X, [10, 8, 6, 4, 2]) === -1, 'perfect positive and perfect negative');
ok(L.spearman(X, [1, 8, 27, 64, 125]) === 1 && L.pearson(X, [1, 8, 27, 64, 125]) < 1, 'a curve that always rises is a perfect rank link but not a perfect straight line');
ok(near(L.spearman([1, 2, 3, 4, 5], [5, 6, 7, 8, 7]), 0.8208, 5e-5), 'Spearman with one tie: 8 / sqrt(10 * 9.5) = 0.8208');
ok(L.pearson(X, Y) === L.pearson(Y, X), 'the order of the two series does not matter');
ok(L.pearson([1, 2, 3], [1, 2]) === null && L.spearman([1, 2, 3], [1, 2]) === null, 'different lengths: no answer');
ok(L.pearson([1, 2], [2, 4]) === null && L.spearman([1, 2], [2, 4]) === null, 'fewer than three points: no answer');
ok(L.pearson([3, 3, 3, 3], [1, 2, 3, 4]) === null && L.pearson([1, 2, 3, 4], [3, 3, 3, 3]) === null && L.spearman([3, 3, 3, 3], [1, 2, 3, 4]) === null, 'a series that never changes: no answer');
ok(L.pearson([1, 2, NaN, 4], [1, 2, 3, 4]) === null && L.pearson([1, 2, 3, 4], [1, Infinity, 3, 4]) === null && L.spearman([1, null, 3, 4], [1, 2, 3, 4]) === null, 'a value that is not a number: no answer');
ok(L.pearson([], []) === null && L.spearman([], []) === null && L.pearson() === null, 'empty input: no answer, no crash');

// the normal curve and the Fisher interval
ok(near(L.normInv(0.975), 1.959964, 1e-5) && L.normInv(0.5) === 0, 'normInv(0.975) = 1.959964 and the middle is 0');
ok(near(L.normInv(0.025), -1.959964, 1e-5) && [0.001, 0.01, 0.2, 0.4].every((p) => near(L.normInv(p) + L.normInv(1 - p), 0, 1e-9)), 'the curve is symmetric');
ok(near(L.normInv(0.84134475), 1, 1e-5) && near(L.normInv(0.9995), 3.290527, 1e-5) && near(L.normInv(1e-9), -5.997807, 1e-5), 'known values in the middle and far in the tails');
ok(L.normInv(0) === null && L.normInv(1) === null && L.normInv(NaN) === null && L.normInv() === null, 'no value outside (0, 1)');
const ci = L.fisherCI(0.5, 28);
ok(ci && near(ci[0], 0.156, 1e-3) && near(ci[1], 0.736, 1e-3), 'r = 0.5 with n = 28 gives about [0.156, 0.736]');
ok(same(L.fisherCI(0.5, 28, 0.95), ci), 'the level defaults to 0.95');
const wide = L.fisherCI(0.5, 12), wider = L.fisherCI(0.5, 28, 0.999);
ok(wide[0] < ci[0] && wide[1] > ci[1], 'fewer points: a wider interval');
ok(wider[0] < ci[0] && wider[1] > ci[1], 'asking for more certainty: a wider interval');
ok(L.fisherCI(0.5, 9.5) && L.fisherCI(0.5, 9.5)[0] < L.fisherCI(0.5, 10)[0], 'n may be a non-integer (the effective n)');
ok(ci[0] < 0.5 && ci[1] > 0.5 && near(L.fisherCI(-0.5, 28)[0], -ci[1], 1e-12), 'the interval holds r and mirrors for a negative r');
ok(L.fisherCI(null, 28) === null && L.fisherCI(1, 28) === null && L.fisherCI(-1, 28) === null && L.fisherCI(0.5, 3) === null && L.fisherCI(0.5, 2) === null && L.fisherCI() === null, 'no interval for no r, a perfect r, or n of 3 or less');

// smooth series
const ramp = Array.from({ length: 40 }, (_, i) => i), flip = Array.from({ length: 40 }, (_, i) => (i % 2 ? 1 : -1));
ok(L.lag1(flip) < -0.9, 'an alternating series has a negative lag-1 autocorrelation');
ok(L.lag1(ramp) > 0.9, 'a slow ramp has a positive lag-1 autocorrelation');
ok(L.lag1([1, 2, 3]) === null && L.lag1([5, 5, 5, 5, 5]) === null && L.lag1([]) === null && L.lag1([1, 2, NaN, 4]) === null, 'no autocorrelation for under four points, a flat series or a bad value');
const waveA = Array.from({ length: 60 }, (_, i) => Math.sin(i / 8)), waveB = Array.from({ length: 60 }, (_, i) => Math.cos(i / 9));
ok(L.effectiveN(waveA, waveB) < 30 && L.effectiveN(waveA, waveB) >= 3, 'two smooth series are worth far fewer than their 60 points');
const nA = noise(11, 400), nB = noise(97, 400);
ok(Math.abs(L.lag1(nA)) < 0.1 && Math.abs(L.lag1(nB)) < 0.1 && L.effectiveN(nA, nB) > 396 && L.effectiveN(nA, nB) <= 400, 'series with no memory keep (almost exactly) all their points');
ok(L.effectiveN(ramp, flip) === 40, 'never more than n: when the formula would give more, the answer is n');
ok(L.effectiveN([1, 2, 3], [3, 1, 2]) === 3 && L.effectiveN([5, 5, 5, 5, 5, 5], ramp.slice(0, 6)) === 6, 'an autocorrelation that cannot be computed is treated as 0');
ok(L.effectiveN(ramp.map((v) => v * v), ramp) >= 3 && L.effectiveN(ramp, ramp) < 10, 'never fewer than 3, even for two near-identical ramps');
ok(L.effectiveN([], []) === 0, 'empty input gives 0, no crash');

// lining series up
const a = [['2026-12-01', 1], ['2026-12-02', 2], ['2026-12-03', 3], ['2026-12-04', 4], ['2026-12-05', 5]];
const b = [['2026-12-01', 10], ['2026-12-02', 20], ['2026-12-03', 30], ['2026-12-04', 40], ['2026-12-05', 50]];
ok(same(L.align(a, b), { t: a.map((p) => p[0]), x: [1, 2, 3, 4, 5], y: [10, 20, 30, 40, 50] }) && same(L.align(a, b, 0), L.align(a, b)), 'same keys are paired, in time order');
ok(same(L.align(a, b, 1), { t: a.slice(0, 4).map((p) => p[0]), x: [1, 2, 3, 4], y: [20, 30, 40, 50] }), 'lag 1: a is paired with b one step later (a leads b)');
ok(same(L.align(a, b, 2).y, [30, 40, 50]) && L.align(a, b, 9).t.length === 0, 'lag 2, and a lag longer than the data pairs nothing');
const holes = [['2026-12-01', 10], ['2026-12-02', null], ['2026-12-04', NaN], ['2026-12-05', 50], ['2026-12-06', 60]];
ok(same(L.align(a, holes), { t: ['2026-12-01', '2026-12-05'], x: [1, 5], y: [10, 50] }), 'a missing day and null or NaN values are skipped, not filled in');
ok(same(L.align([['2026-12-01', undefined], ['2026-12-02', 2]], b).x, [2]), 'a missing value on the a side is skipped too');
ok(same(L.align(a, holes, 1), { t: ['2026-12-04', '2026-12-05'], x: [4, 5], y: [50, 60] }), 'with gaps, the lag counts steps in b\'s own list of keys');
ok(same(L.align(a.slice().reverse(), b).x, [1, 2, 3, 4, 5]), 'the output is in time order even when the input is not');
ok(same(L.align([['2026-12-01T13', 1], ['2026-12-01T14', 2]], [['2026-12-01T14', 9]]), { t: ['2026-12-01T14'], x: [2], y: [9] }), 'hour keys work the same way');
ok(same(L.align([], []), { t: [], x: [], y: [] }) && same(L.align(), { t: [], x: [], y: [] }) && same(L.align(a, null, 1), { t: [], x: [], y: [] }), 'empty input pairs nothing, no crash');

// daily and monthly means
const hours = [];
for (let h = 0; h < 24; h++) hours.push(['2026-12-01T' + String(h).padStart(2, '0') + ':00:00Z', h]);
for (let h = 0; h < 10; h++) hours.push(['2026-12-02T' + String(h).padStart(2, '0') + ':00:00Z', 100]);
for (let h = 0; h < 24; h++) hours.push(['2026-12-03T' + String(h).padStart(2, '0') + ':00:00Z', h < 18 ? 6 : null]);
const dm = L.dailyMeans(hours);
ok(same(dm, [['2026-12-01', 11.5, 24], ['2026-12-03', 6, 18]]), 'a day with only 10 hours is left out (not zero); null hours are not counted');
ok(same(L.dailyMeans(hours, 10).map((d) => d[0]), ['2026-12-01', '2026-12-02', '2026-12-03']) && L.dailyMeans(hours, 19).length === 1, 'the minimum count can be changed');
ok(same(L.dailyMeans([]), []) && same(L.dailyMeans(), []) && same(L.monthlyMeans([]), []), 'no points, no means, no crash');
const year = []; for (let i = 0; i < 31; i++) year.push([day(i), 2]); for (let i = 31; i < 46; i++) year.push([day(i), 9]);
ok(same(L.monthlyMeans(year), [['2026-01', 2, 31]]) && same(L.monthlyMeans(year, 15), [['2026-01', 2, 31], ['2026-02', 9, 15]]), 'a month with only 15 days is left out by default (20 needed)');
ok(same(L.monthlyMeans(L.dailyMeans(hours), 1), [['2026-12', 8.75, 2]]), 'monthly means can be built from the daily means');

// words
ok(L.describe(0.19, -0.1, 0.4).strength === 'none' && L.describe(0.2, 0.1, 0.3).strength === 'weak', 'boundary at 0.2');
ok(L.describe(0.39, 0.1, 0.5).strength === 'weak' && L.describe(0.4, 0.1, 0.5).strength === 'moderate', 'boundary at 0.4');
ok(L.describe(0.69, 0.5, 0.8).strength === 'moderate' && L.describe(0.7, 0.5, 0.8).strength === 'strong' && L.describe(-0.7, -0.8, -0.5).strength === 'strong', 'boundary at 0.7, by size not sign');
ok(L.describe(0.5, 0.1, 0.7).direction === 'same' && L.describe(-0.5, -0.7, -0.1).direction === 'opposite' && L.describe(-0.1, -0.3, 0.1).direction === 'none', 'direction, and no direction when there is no strength');
ok(L.describe(0.5, 0.1, 0.7).sure === true && L.describe(-0.5, -0.7, -0.1).sure === true && L.describe(0.5, -0.1, 0.8).sure === false && L.describe(0.5, 0, 0.8).sure === false, 'sure only when the interval excludes 0');
ok(same(L.describe(null, null, null), { strength: 'none', direction: 'none', sure: false }) && same(L.describe(), { strength: 'none', direction: 'none', sure: false }) && L.describe(0.5, null, null).sure === false, 'no number or no interval is never sure');

// the scan
const N = 60, base = noise(5, N);
const mk = (id, group, vals, step) => ({ id, group, step: step || 'day', points: days(vals) });
const dust = mk('dust', 'dust-model', base);
const st1 = mk('st1', 'pm10-stations', base.map((v, i) => v + 0.2 * noise(6, N)[i]));
const st2 = mk('st2', 'pm10-stations', base.map((v, i) => v + 0.2 * noise(7, N)[i]));
const others = ['wind', 'rain', 'temp', 'traffic', 'pressure', 'humidity'].map((g, i) => mk(g, g, noise(100 + 13 * i, N)));
const big = L.scan([dust, st1, st2].concat(others), { maxShown: 100 });
const find = (res, p, q) => res.shown.find((s) => (s.a === p && s.b === q) || (s.a === q && s.b === p));
ok(big.tried === 35 && big.shown.length === 35 && big.refused.length === 0, '9 series make 36 pairs; the one same-group pair is left out, so 35 are tried');
ok(!find(big, 'st1', 'st2') && !big.refused.some((s) => (s.a === 'st1' && s.b === 'st2') || (s.a === 'st2' && s.b === 'st1')), 'two series of the same group are never compared, not even refused');
ok(big.level === 1 - 0.05 / big.tried && big.level > 0.998, 'the level is 1 - 0.05 / tried (Bonferroni)');
const strong = find(big, 'dust', 'st1');
ok(strong && strong.sure && strong.strength === 'strong' && strong.direction === 'same' && strong.lo > 0.5 && strong.rho > 0.8, 'a strongly related pair is sure, strong and in the same direction');
ok(big.shown[0].r >= 0.9 && big.shown.every((s, i) => i === 0 || Math.abs(s.r) <= Math.abs(big.shown[i - 1].r)), 'strongest first');
const loose = find(big, 'wind', 'rain');
ok(loose && !loose.sure && loose.lo < 0 && loose.hi > 0, 'an unrelated pair among many is not sure');
ok(big.shown.filter((s) => !['dust', 'st1', 'st2'].includes(s.a) && !['dust', 'st1', 'st2'].includes(s.b)).every((s) => !s.sure), 'none of the 15 unrelated pairs is sure');
ok(strong.n === 60 && strong.nEff <= 60 && strong.nEff >= 3 && strong.first === day(0) && strong.last === day(59) && strong.lag === 0, 'each result carries n, the effective n and the first and last key');
const dec = (v, d) => Math.abs(v * Math.pow(10, d) - Math.round(v * Math.pow(10, d))) < 1e-6;
ok(big.shown.every((s) => dec(s.r, 3) && dec(s.rho, 3) && dec(s.lo, 3) && dec(s.hi, 3) && dec(s.nEff, 1) && s.lo <= s.r && s.r <= s.hi), 'numbers are rounded for display and the interval holds r');
ok(same(Object.keys(strong).sort(), ['a', 'b', 'direction', 'first', 'hi', 'lag', 'last', 'lo', 'n', 'nEff', 'r', 'rho', 'strength', 'sure'].sort()), 'a result is about a pair of series and nothing else (no ranking of places)');
ok(L.scan([dust, st1, st2].concat(others)).shown.length === 12 && L.scan([dust, st1, st2].concat(others), { maxShown: 3 }).shown.length === 3 && L.scan([dust, st1, st2].concat(others), { maxShown: 3 }).tried === 35, 'shown is cut to 12 by default; the cut does not change what was tried');
ok(same(big, L.scan([dust, st1, st2].concat(others), { maxShown: 100 })), 'running twice gives the same output');
// a looser bar for one pair alone than for the same pair among many
const alone = L.scan([dust, st1]);
ok(alone.tried === 1 && alone.level === 0.95 && alone.shown[0].lo > strong.lo && alone.shown[0].hi < strong.hi, 'the same pair has a wider interval when many pairs were tried');
// different steps
const hourly = { id: 'h', group: 'wind', step: 'hour', points: days(noise(3, N)) };
const mixed = L.scan([dust, hourly]);
ok(mixed.tried === 0 && mixed.shown.length === 0 && mixed.refused.length === 0, 'series with different steps are never paired');
// refused
const short = mk('short', 'wind', noise(8, 19)), flat = mk('flat', 'rain', new Array(N).fill(4));
const ref = L.scan([dust, short, flat]);
ok(ref.tried === 0 && ref.shown.length === 0 && ref.refused.length === 3, 'thin or flat pairs are refused and do not count as tried');
ok(same(ref.refused.find((s) => s.a === 'dust' && s.b === 'short'), { a: 'dust', b: 'short', lag: 0, n: 19, reason: 'too-few' }), '19 shared days is too few for daily series (20 needed)');
ok(same(ref.refused.find((s) => s.a === 'dust' && s.b === 'flat'), { a: 'dust', b: 'flat', lag: 0, n: 60, reason: 'flat' }), 'a series that never changes is refused as flat');
ok(L.scan([dust, short], { minN: 19 }).tried === 1 && L.scan([dust, short], { minN: { day: 19 } }).tried === 1 && L.scan([dust, short], { minN: { hour: 5 } }).tried === 0, 'minN can be a number or an object by step');
const h30 = (id, group, seed) => ({ id, group, step: 'hour', points: days(noise(seed, 30)) });
const m12 = (id, group, seed, n) => ({ id, group, step: 'month', points: noise(seed, n).map((v, i) => ['2026-' + String(i + 1).padStart(2, '0'), v]) });
ok(L.scan([h30('p', 'x', 1), h30('q', 'y', 2)]).tried === 1 && L.scan([h30('p', 'x', 1), { id: 'q', group: 'y', step: 'hour', points: days(noise(2, 23)) }]).refused[0].reason === 'too-few', 'hourly series need 24 shared points');
ok(L.scan([m12('p', 'x', 1, 12), m12('q', 'y', 2, 12)]).tried === 1 && L.scan([m12('p', 'x', 1, 12), m12('q', 'y', 2, 11)]).refused[0].n === 11, 'monthly series need 12 shared points');
// lags: b follows a two days later
const lead = mk('lead', 'dust-model', base), follow = mk('follow', 'pm10-stations', base.map((_, i) => (i >= 2 ? base[i - 2] : 0.1) + 0.1 * noise(9, N)[i]));
const lagged = L.scan([lead, follow, others[0]], { lags: [0, 1, 2], maxShown: 100 });
ok(lagged.tried === 15 && lagged.level === 1 - 0.05 / 15, 'tried counts every lag and both directions: 3 pairs x (1 + 2 + 2)');
ok(lagged.shown.length === 3 && new Set(lagged.shown.map((s) => [s.a, s.b].sort().join('|'))).size === 3, 'shown keeps one lag per pair');
ok(lagged.shown[0].a === 'lead' && lagged.shown[0].b === 'follow' && lagged.shown[0].lag === 2 && lagged.shown[0].sure && lagged.shown[0].n === 58 && lagged.shown[0].first === day(0) && lagged.shown[0].last === day(57), 'the kept lag is the strongest one, with the leading series as a');
ok(L.scan([lead, follow], { lags: [2] }).tried === 2 && L.scan([lead, follow], { lags: [] }).tried === 0, 'a lagged pair is tried in both directions; no lags, nothing tried');
ok(same(lagged, L.scan([lead, follow, others[0]], { lags: [0, 1, 2], maxShown: 100 })), 'the lagged scan is deterministic too');
// an exact copy in another group
const copy = L.scan([dust, mk('copy', 'other', base)]).shown[0];
ok(copy.r === 1 && copy.sure && copy.strength === 'strong', 'an exact copy is a perfect, sure link');
// empty
const none = L.scan([]);
ok(none.tried === 0 && same(none.shown, []) && same(none.refused, []) && none.level === 0.95, 'empty input: nothing tried, nothing shown, the usual 95 % level');
ok(same(L.scan(), none) && same(L.scan(null, null), none) && same(L.scan([null, {}, { id: 'x' }]), none) && same(L.scan([dust]), none), 'missing or broken input does not crash');
ok(L.scan([{ id: 'p', group: 'x', step: 'day' }, { id: 'q', group: 'y', step: 'day', points: [] }]).refused[0].reason === 'too-few', 'series without points are refused as too few');
// the file itself
const src = fs.readFileSync(path.join(__dirname, '../../linkstats.js'), 'utf8') + fs.readFileSync(__filename, 'utf8');
ok(!src.includes(String.fromCharCode(171)) && !src.includes(String.fromCharCode(187)) && !/Math\.random|Date\.now|require\(/.test(fs.readFileSync(path.join(__dirname, '../../linkstats.js'), 'utf8')), 'no guillemets; the module uses no clock, no randomness and no other module');
console.log('linkstats: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
