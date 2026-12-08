// linkstats.js: careful statistics for the "which series move together" tool.
//
// Pure functions only: no files, no network, no clock, no randomness. The same
// input always gives the same output, so a class can check any number by hand.
//
// Two honest habits are built in, because the readers are students:
//
//  1. It refuses rather than guesses. With too few points, or a series that
//     never changes, there is no correlation to report, so the answer is null
//     (or the pair goes to a "refused" list with the reason), never a number.
//
//  2. It corrects for the two classic traps.
//     a) Smooth time series. Today's air is much like yesterday's, so 60 daily
//        values are worth fewer than 60 independent measurements. We estimate
//        that smaller "effective" number and use it for the uncertainty.
//     b) Trying many pairs. If you test 100 pairs, a few will look related by
//        pure luck. We ask for more certainty from each pair the more pairs we
//        try (Bonferroni).
//
// A correlation says two series rise and fall together. It does not say that
// one causes the other, and nothing here ranks places against each other.
'use strict';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const list = (v) => (Array.isArray(v) ? v : []);
const allNum = (xs) => xs.every(isNum);
// Round for display. "+ 0" turns -0 into 0 so the output never shows "-0".
const roundTo = (v, d) => (isNum(v) ? Math.round(v * Math.pow(10, d)) / Math.pow(10, d) + 0 : null);
const cmp = (p, q) => (p < q ? -1 : p > q ? 1 : 0);

// ---------- the basics ----------

// Average. An empty list has no average, so the answer is null, not 0.
function mean(xs) {
  xs = list(xs);
  if (!xs.length || !allNum(xs)) return null;
  let s = 0;
  for (const v of xs) s += v;
  return s / xs.length;
}

// Sample standard deviation (divide by n - 1, because the mean was estimated
// from the same data). Needs at least two values.
function sd(xs) {
  xs = list(xs);
  const m = mean(xs);
  if (m === null || xs.length < 2) return null;
  let s = 0;
  for (const v of xs) s += (v - m) * (v - m);
  return Math.sqrt(s / (xs.length - 1));
}

// Ranks from 1 (smallest) upwards. Equal values share the average of the
// places they take, so [10, 20, 20, 30] gives [1, 2.5, 2.5, 4]. Sharing is the
// fair choice: the order of equal values carries no information.
function rank(xs) {
  xs = list(xs);
  const order = xs.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const out = new Array(xs.length);
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    const shared = (i + j) / 2 + 1; // average of places i+1 .. j+1
    for (let k = i; k <= j; k++) out[order[k][1]] = shared;
    i = j + 1;
  }
  return out;
}

// ---------- correlation ----------

// Pearson correlation: +1 when the two series rise and fall together on a
// straight line, -1 when one rises as the other falls, near 0 when there is no
// straight-line link. Null when the question has no honest answer.
function pearson(xs, ys) {
  xs = list(xs); ys = list(ys);
  const n = xs.length;
  if (n !== ys.length || n < 3 || !allNum(xs) || !allNum(ys)) return null;
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx, dy = ys[i] - my;
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy;
  }
  // A series that never changes cannot "move together" with anything.
  if (!(sxx > 0) || !(syy > 0)) return null;
  const r = sxy / Math.sqrt(sxx * syy);
  if (!Number.isFinite(r)) return null;
  // Rounding inside the computer can give 1.0000000000000002; pull it back.
  return Math.max(-1, Math.min(1, r));
}

// Spearman correlation: Pearson on the ranks. It asks only "when one is
// higher, is the other higher too?", so a single extreme day (a dust storm)
// cannot dominate the answer the way it can with Pearson.
function spearman(xs, ys) {
  xs = list(xs); ys = list(ys);
  if (xs.length !== ys.length || xs.length < 3 || !allNum(xs) || !allNum(ys)) return null;
  return pearson(rank(xs), rank(ys));
}

// ---------- trap 1: smooth series ----------

// Lag-1 autocorrelation: how much each value resembles the one just before it.
// Near +1 for a slow, smooth series; near 0 for values with no memory;
// negative for a series that flips up and down.
function lag1(xs) {
  xs = list(xs);
  const n = xs.length;
  if (n < 4 || !allNum(xs)) return null;
  const m = mean(xs);
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    den += (xs[i] - m) * (xs[i] - m);
    if (i + 1 < n) num += (xs[i] - m) * (xs[i + 1] - m);
  }
  if (!(den > 0)) return null;
  return Math.max(-1, Math.min(1, num / den));
}

// Effective number of independent points for a correlation of two time series:
//
//     nEff = n * (1 - a*b) / (1 + a*b)
//
// where a and b are the lag-1 autocorrelations of the two series.
// Reference: Bartlett (1935), J. Royal Statistical Society 98, 536-543; the
// first-order form above is the one in Bretherton et al. (1999), J. Climate 12.
//
// Why: two smooth series can drift the same way for weeks by chance. Counting
// every day as a fresh piece of evidence would make us far too sure.
// The result is kept between 3 and n: we never claim MORE evidence than the
// points we have, and below 3 no interval can be computed at all.
function effectiveN(xs, ys) {
  xs = list(xs); ys = list(ys);
  const n = Math.min(xs.length, ys.length);
  if (n <= 3) return n;
  const a = lag1(xs), b = lag1(ys);
  const ab = (a === null ? 0 : a) * (b === null ? 0 : b);
  if (ab >= 1) return 3;
  const ne = n * (1 - ab) / (1 + ab);
  return Math.max(3, Math.min(n, ne));
}

// ---------- the uncertainty of a correlation ----------

// Inverse of the standard normal curve: the z value below which a share p of
// the bell curve lies (normInv(0.975) is the familiar 1.96).
// Peter Acklam's rational approximation; relative error about 1.2e-9.
// We need it because the Bonferroni level changes with the number of pairs,
// so a fixed table value such as 1.96 would be wrong.
function normInv(p) {
  if (!isNum(p) || p <= 0 || p >= 1) return null;
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  const low = 0.02425;
  const tail = (q) => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  if (p < low) return tail(Math.sqrt(-2 * Math.log(p)));
  // The upper tail is computed as the mirror of the lower one, so the function
  // is exactly symmetric: normInv(1 - p) = -normInv(p).
  if (p > 1 - low) return -tail(Math.sqrt(-2 * Math.log(1 - p)));
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

// Confidence interval for a correlation by the Fisher z transform.
// Correlations are squeezed between -1 and 1, so their uncertainty is lopsided
// near the ends. Fisher's trick (z = atanh r) stretches the scale so the
// uncertainty becomes a plain bell curve with standard error 1/sqrt(n - 3);
// we take the interval there and transform back with tanh.
// n may be the effective n, so it need not be a whole number.
function fisherCI(r, n, level) {
  if (level === undefined || level === null) level = 0.95;
  if (!isNum(r) || !isNum(n) || !isNum(level)) return null;
  if (Math.abs(r) >= 1 || n <= 3 || level <= 0 || level >= 1) return null;
  const q = normInv(1 - (1 - level) / 2);
  if (q === null) return null;
  const z = Math.atanh(r), half = q / Math.sqrt(n - 3);
  return [Math.tanh(z - half), Math.tanh(z + half)];
}

// ---------- lining two series up in time ----------

// Sort a list of [key, value] by key and keep one entry per key (the last one
// given), so a repeated key cannot be counted twice.
function ordered(points) {
  const seen = new Map();
  for (const p of list(points)) {
    if (!Array.isArray(p) || typeof p[0] !== 'string') continue;
    seen.set(p[0], p[1]);
  }
  return Array.from(seen.entries()).sort((p, q) => cmp(p[0], q[0]));
}

// Pair the values of a and b that belong to the same moment.
// With lag k > 0, a's value is paired with the value k steps LATER in b's own
// ordered list of keys: "a leads b by k steps" (does dust in the model today
// go with dust at the station tomorrow?). The key in t is always a's key.
// A pair with a missing value on either side is skipped, never filled in.
function align(a, b, lag) {
  const k = isNum(lag) ? Math.trunc(lag) : 0;
  const A = ordered(a), B = ordered(b);
  const where = new Map();
  B.forEach((p, i) => where.set(p[0], i));
  const out = { t: [], x: [], y: [] };
  for (const [key, x] of A) {
    if (!where.has(key)) continue;
    const j = where.get(key) + k;
    if (j < 0 || j >= B.length) continue;
    const y = B[j][1];
    if (!isNum(x) || !isNum(y)) continue;
    out.t.push(key); out.x.push(x); out.y.push(y);
  }
  return out;
}

// ---------- averaging over a day or a month ----------

// Group [key, value] points by the first `len` characters of the key and
// average each group. A group with fewer than minCount real values is LEFT
// OUT: a "daily mean" built from three night-time hours is not a daily mean,
// and writing 0 for it would invent a measurement.
function groupMeans(points, len, minCount) {
  const groups = new Map();
  for (const p of list(points)) {
    if (!Array.isArray(p) || typeof p[0] !== 'string' || p[0].length < len || !isNum(p[1])) continue;
    const g = p[0].slice(0, len);
    const cur = groups.get(g) || { sum: 0, count: 0 };
    cur.sum += p[1]; cur.count += 1;
    groups.set(g, cur);
  }
  return Array.from(groups.entries())
    .filter((e) => e[1].count >= minCount)
    .sort((p, q) => cmp(p[0], q[0]))
    .map((e) => [e[0], e[1].sum / e[1].count, e[1].count]);
}

// Hourly points -> [[day, mean, count]]. Default: at least 18 of the 24 hours.
function dailyMeans(points, minCount) {
  return groupMeans(points, 10, isNum(minCount) ? minCount : 18);
}

// Daily points -> [[month, mean, count]]. Default: at least 20 days.
function monthlyMeans(points, minCount) {
  return groupMeans(points, 7, isNum(minCount) ? minCount : 20);
}

// ---------- words for a number ----------

// Turn a correlation and its interval into plain words.
// "sure" is true only when the whole interval is on one side of zero: if zero
// is inside, the data cannot even tell us the direction of the link.
function describe(r, lo, hi) {
  if (!isNum(r)) return { strength: 'none', direction: 'none', sure: false };
  const s = Math.abs(r);
  const strength = s < 0.2 ? 'none' : s < 0.4 ? 'weak' : s < 0.7 ? 'moderate' : 'strong';
  const direction = strength === 'none' ? 'none' : r > 0 ? 'same' : 'opposite';
  const sure = isNum(lo) && isNum(hi) && lo <= hi && (lo > 0 || hi < 0);
  return { strength, direction, sure };
}

// ---------- trap 2: trying many pairs ----------

const DEFAULT_MIN_N = { day: 20, hour: 24, month: 12 };

function minNFor(step, opt) {
  if (isNum(opt)) return opt;
  if (opt && typeof opt === 'object' && isNum(opt[step])) return opt[step];
  return Object.prototype.hasOwnProperty.call(DEFAULT_MIN_N, step) ? DEFAULT_MIN_N[step] : 20;
}

// Look at every sensible pair of series and report which move together.
//
// Which pairs: same time step (an hourly series cannot be lined up with a
// monthly one) and DIFFERENT group. Two series of the same group, for example
// two PM10 stations, are never compared: that would turn the tool into a
// league table of places, which is not its purpose.
//
// Bonferroni: the confidence level for every interval is 1 - 0.05 / tried.
// With 1 pair that is the usual 95 %; with 50 pairs each one must reach
// 99.9 %. That keeps the chance of even one false "sure" at about 5 % for the
// whole scan, however many pairs were tried. Every lag and both directions
// count as tries, because each one was a fresh chance to be fooled.
function scan(series, opts) {
  opts = opts && typeof opts === 'object' ? opts : {};
  const all = list(series).filter((s) => s && typeof s === 'object');
  // Lags as whole, non-negative, distinct numbers; the default is "same moment".
  let lags = Array.isArray(opts.lags) ? opts.lags : [0];
  lags = Array.from(new Set(lags.filter(isNum).map((k) => Math.abs(Math.trunc(k))))).sort((p, q) => p - q);
  const maxShown = isNum(opts.maxShown) ? Math.max(0, Math.trunc(opts.maxShown)) : 12;

  const refused = [], kept = [];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const s = all[i], u = all[j];
      if (s.step !== u.step || s.group === u.group) continue;
      const need = minNFor(s.step, opts.minN);
      for (const lag of lags) {
        // At lag 0 the two directions are the same question, so it is asked
        // once. With a lag, "s leads u" and "u leads s" are different.
        const directions = lag === 0 ? [[s, u]] : [[s, u], [u, s]];
        for (const [lead, follow] of directions) {
          const al = align(lead.points, follow.points, lag);
          const n = al.t.length;
          if (n < need) { refused.push({ a: lead.id, b: follow.id, lag, n, reason: 'too-few' }); continue; }
          const r = pearson(al.x, al.y);
          if (r === null) { refused.push({ a: lead.id, b: follow.id, lag, n, reason: 'flat' }); continue; }
          kept.push({ pair: i + ':' + j, a: lead.id, b: follow.id, lag, n, r, al });
        }
      }
    }
  }

  const tried = kept.length;
  const level = tried > 0 ? 1 - 0.05 / tried : 0.95;

  const results = kept.map((c) => {
    const nEff = effectiveN(c.al.x, c.al.y);
    let ci = fisherCI(c.r, nEff, level);
    // An exact straight line (|r| = 1) has no Fisher interval because atanh is
    // infinite there; the interval shrinks to the single point r.
    if (ci === null && Math.abs(c.r) === 1 && nEff > 3) ci = [c.r, c.r];
    const r = roundTo(c.r, 3);
    const lo = ci ? roundTo(ci[0], 3) : null, hi = ci ? roundTo(ci[1], 3) : null;
    // The words are chosen from the rounded numbers, so the word on screen
    // always agrees with the number on screen.
    const words = describe(r, lo, hi);
    return {
      pair: c.pair, a: c.a, b: c.b, lag: c.lag, n: c.n, nEff: roundTo(nEff, 1),
      r, rho: roundTo(spearman(c.al.x, c.al.y), 3), lo, hi,
      strength: words.strength, direction: words.direction, sure: words.sure,
      first: c.al.t[0], last: c.al.t[c.n - 1]
    };
  });

  // Strongest first. Ties are broken by names and lag so the order never
  // depends on chance and two runs always agree.
  results.sort((p, q) => Math.abs(q.r) - Math.abs(p.r) ||
    cmp(String(p.a), String(q.a)) || cmp(String(p.b), String(q.b)) || p.lag - q.lag);

  // One line per pair: only its strongest lag is shown (the others were still
  // counted in "tried", so showing the best one is not cheating).
  const seen = new Set(), shown = [];
  for (const res of results) {
    if (seen.has(res.pair)) continue;
    seen.add(res.pair);
    const row = Object.assign({}, res);
    delete row.pair;
    shown.push(row);
  }
  return { tried, shown: shown.slice(0, maxShown), refused, level };
}

module.exports = {
  mean, sd, rank, pearson, spearman, lag1, effectiveN, normInv, fisherCI,
  align, dailyMeans, monthlyMeans, describe, scan
};
