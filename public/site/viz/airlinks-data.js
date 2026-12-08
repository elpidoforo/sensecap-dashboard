/*
  airlinks-data.js: the model for the page "Air, energy and health" (#/airlinks).
  Pure: no DOM, no clock, no network. Inputs: fieldwork/airlinks.json (published figures read from named pages, each marked as read
  once or twice) and fieldwork/power.json (Eurostat monthly net generation by fuel, GWh).
  What it computes: the share of a month's electricity that came from solar, wind and bioenergy (a sum and a division, tested),
  and the state of the replay at a time T. Nothing else. It never ranks places, never adds the three health estimates together
  (they overlap), never draws an unknown value as zero, and never invents a number for a district: Cyprus is one region in the
  European health statistics, and the model says so.
  Every figure keeps the id of its source; the list of references is built from the sources that the shown layers actually use.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.SC = root.SC || {}; root.SC.viz = root.SC.viz || {}; root.SC.viz.airlinksData = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const EMPTY = ['The published figures could not be loaded.', 'Τα δημοσιευμένα στοιχεία δεν φόρτωσαν.'];
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
  const pair = (p, fb) => (Array.isArray(p) && typeof p[0] === 'string' ? [p[0], typeof p[1] === 'string' && p[1] ? p[1] : p[0]] : [String(fb == null ? '' : fb), String(fb == null ? '' : fb)]);
  const safeUrl = (u) => (typeof u === 'string' && /^https:\/\/[^\s"<>]+$/.test(u) ? u : null);
  const KIND = {
    measured: ['MEASURED', 'ΜΕΤΡΗΣΗ'], reported: ['REPORTED', 'ΑΝΑΦΟΡΑ'], estimate: ['ESTIMATE', 'ΕΚΤΙΜΗΣΗ'],
    model: ['MODEL', 'ΜΟΝΤΕΛΟ'], satellite: ['SATELLITE', 'ΔΟΡΥΦΟΡΟΣ'],
  };
  // the fuels of fieldwork/power.json, in drawing order (the Eurostat codes are kept)
  const FUELS = [
    { id: 'O4000XBIO', n: ['Oil', 'Πετρέλαιο'], renewable: false }, { id: 'RA420', n: ['Solar', 'Ηλιακή'], renewable: true },
    { id: 'RA300', n: ['Wind', 'Αιολική'], renewable: true }, { id: 'CF_R', n: ['Bioenergy', 'Βιοενέργεια'], renewable: true }];

  // the layers, bottom to top. Each lists the source ids that stand behind it.
  const LAYERS = [
    { id: 'people', kind: 'reported', n: ['Residents by district', 'Κάτοικοι ανά επαρχία'], d: ['Census of 1 October 2021. Shown as numbers, never ranked.', 'Απογραφή 1ης Οκτωβρίου 2021. Φαίνονται ως αριθμοί, χωρίς κατάταξη.'], src: ['cystat-census-2021'] },
    { id: 'air', kind: 'measured', n: ['Air-quality stations', 'Σταθμοί ποιότητας αέρα'], d: ['The national network as listed in the 2018 technical report. Positions only; no values are drawn here.', 'Το εθνικό δίκτυο όπως αναφέρεται στην τεχνική έκθεση του 2018. Μόνο θέσεις· δεν σχεδιάζονται τιμές.'], src: ['dli-report-2018'] },
    { id: 'power', kind: 'reported', n: ['Power stations and their CO₂', 'Σταθμοί ηλεκτροπαραγωγής και CO₂'], d: ['The three stations of the Electricity Authority. Rings show the CO₂ each reported for 2024.', 'Οι τρεις σταθμοί της ΑΗΚ. Οι κύκλοι δείχνουν το CO₂ που ανέφερε ο καθένας για το 2024.'], src: ['eac-sustainability-2024', 'eac-stations'] },
    { id: 'health', kind: 'estimate', n: ['Health: one number for the whole island', 'Υγεία: ένας αριθμός για όλο το νησί'], d: ['The European estimate covers all of Cyprus. There is no honest figure per district, so none is drawn.', 'Η ευρωπαϊκή εκτίμηση καλύπτει όλη την Κύπρο. Δεν υπάρχει έγκυρος αριθμός ανά επαρχία, γι\' αυτό δεν σχεδιάζεται κανένας.'], src: ['etc-he-2025-8', 'eionet-nuts2024'] }];
  // layers that exist as ideas but are not connected: said plainly, never drawn
  const NOT_YET = [
    { id: 'no2', kind: 'satellite', n: ['Nitrogen dioxide from space', 'Διοξείδιο του αζώτου από δορυφόρο'], d: ['Needs a server step that is not built yet.', 'Χρειάζεται ένα βήμα στον διακομιστή που δεν έχει φτιαχτεί ακόμη.'] },
    { id: 'dust', kind: 'model', n: ['Desert dust (forecast model)', 'Σκόνη από την έρημο (μοντέλο πρόγνωσης)'], d: ['Needs the live model feed; not connected yet.', 'Χρειάζεται την ζωντανή ροή του μοντέλου· δεν έχει συνδεθεί ακόμη.'] }];

  function stations(d) {
    const list = d && d.air && Array.isArray(d.air.stations) ? d.air.stations : [];
    return list.filter((s) => s && num(s.lat) != null && num(s.lng) != null).map((s) => ({ name: pair(s.name), type: String(s.type || ''), lat: s.lat, lng: s.lng, active2018: s.active2018 === true }))
      .sort((a, b) => a.name[0].localeCompare(b.name[0]));   // alphabetical: no ranking
  }
  function power(d) {
    const list = d && d.energy && Array.isArray(d.energy.stations) ? d.energy.stations : [];
    return list.filter((s) => s && num(s.lat) != null && num(s.lng) != null).map((s) => {
      const c = (Array.isArray(s.co2) ? s.co2 : []).filter((x) => x && num(x.t) != null && num(x.year) != null).sort((a, b) => b.year - a.year)[0] || null;
      return { id: String(s.id), name: pair(s.name), mw: num(s.mw), co2: c ? { year: c.year, t: c.t } : null, lat: s.lat, lng: s.lng, secondary: s.coordsSecondary === true, units: pair(s.units) };
    }).sort((a, b) => a.name[0].localeCompare(b.name[0]));
  }
  function districts(d) {
    const c = d && d.people && d.people.census, list = c && Array.isArray(c.districts) ? c.districts : [];
    return { date: c && c.date || null, total: c ? num(c.total) : null, list: list.filter((x) => x && num(x.residents) != null).map((x) => ({ id: String(x.id), name: pair(x.name, x.id), residents: x.residents })) };
  }
  // monthly electricity: [{ ym, values:{fuel:GWh|null}, total, renewable, share }]
  function months(p) {
    const series = p && Array.isArray(p.series) ? p.series : [], by = {}; series.forEach((s) => { const code = s && (s.code || s.c), pts = s && (s.points || s.p); if (code) by[code] = new Map((Array.isArray(pts) ? pts : []).filter(Array.isArray).map((q) => [String(q[0]).slice(0, 7), num(q[1])])); });
    const tot = by.TOTAL; if (!tot) return [];
    const out = [];
    Array.from(tot.keys()).sort().forEach((ym) => {
      const total = tot.get(ym); if (total == null || total <= 0) return;   // a month that was not reported is not drawn as zero
      const values = {}; let ren = 0, all = true;
      FUELS.forEach((f) => { const v = by[f.id] && by[f.id].has(ym) ? by[f.id].get(ym) : null; values[f.id] = v; if (v == null) all = false; else if (f.renewable) ren += v; });
      out.push({ ym, values, total, renewable: all ? ren : null, share: all ? ren / total : null });
    });
    return out;
  }
  const monthText = (ym) => { const m = /^(\d{4})-(\d{2})$/.exec(ym || ''); const N = [['Jan', 'Ιαν'], ['Feb', 'Φεβ'], ['Mar', 'Μαρ'], ['Apr', 'Απρ'], ['May', 'Μάι'], ['Jun', 'Ιουν'], ['Jul', 'Ιουλ'], ['Aug', 'Αυγ'], ['Sep', 'Σεπ'], ['Oct', 'Οκτ'], ['Nov', 'Νοε'], ['Dec', 'Δεκ']]; return m && +m[2] >= 1 && +m[2] <= 12 ? [N[+m[2] - 1][0] + ' ' + m[1], N[+m[2] - 1][1] + ' ' + m[1]] : [String(ym), String(ym)]; };
  function health(d) {
    const h = d && d.health || {}, b = Array.isArray(h.burden) ? h.burden : [], order = ['pm25', 'no2', 'o3'];
    const NAME = { pm25: ['Fine particles (PM2.5)', 'Λεπτά σωματίδια (PM2.5)'], no2: ['Nitrogen dioxide (NO₂)', 'Διοξείδιο του αζώτου (NO₂)'], o3: ['Ozone (O₃)', 'Όζον (O₃)'] };
    const rows = order.map((k) => b.filter((x) => x && x.pollutant === k && num(x.deaths) != null).sort((x, y) => y.year - x.year)[0]).filter(Boolean)
      .map((x) => ({ id: x.pollutant, name: NAME[x.pollutant], year: x.year, deaths: x.deaths, lo: num(x.lo), hi: num(x.hi), yll: num(x.yll), ages: String(x.ages || ''), src: x.src, read: x.read }));
    return { rows, method: h.method ? { text: pair(h.method.text), change: pair(h.method.changeNote), rr: h.method.rr, ages: h.method.ages } : null,
      noDistrict: h.districtDeaths && h.districtDeaths.available === false ? pair(h.districtDeaths.why) : pair(['No figure per district is shown.', 'Δεν εμφανίζεται αριθμός ανά επαρχία.']),
      overlapNote: ['The three estimates overlap, so they are not added together.', 'Οι τρεις εκτιμήσεις επικαλύπτονται, γι\' αυτό δεν προστίθενται.'] };
  }
  function references(d, p, layerIds) {
    const srcs = d && Array.isArray(d.sources) ? d.sources : [], want = new Set(); LAYERS.forEach((l) => { if (layerIds.indexOf(l.id) >= 0) l.src.forEach((s) => want.add(s)); });
    ['eea-country-facts-2025', 'eea-method-note-2026', 'who-aqg-2021', 'eu-2024-2881', 'cystat-health-2022', 'tsoc-capacity', 'eac-sustainability-2023'].forEach((s) => want.add(s));
    const USE = { 'eea-country-facts-2025': 'health', 'eea-method-note-2026': 'health', 'cystat-health-2022': 'health', 'who-aqg-2021': 'air', 'eu-2024-2881': 'air', 'tsoc-capacity': 'power', 'eac-sustainability-2023': 'power' };
    const useOf = (id) => { const l = LAYERS.find((x) => x.src.indexOf(id) >= 0); return USE[id] || (l ? l.id : 'power'); };
    const out = srcs.filter((s) => s && want.has(s.id) && safeUrl(s.url)).map((s) => ({ id: s.id, name: String(s.name || s.id), url: safeUrl(s.url), licence: String(s.licence || 'not stated'), covers: String(s.covers || ''), use: useOf(s.id) }));
    if (p && safeUrl(p.catalogueUrl)) out.unshift({ id: 'eurostat-nrg-cb-pem', name: String(p.title || 'Eurostat nrg_cb_pem'), url: safeUrl(p.catalogueUrl), licence: String(p.licence || 'not stated'), covers: 'monthly electricity by fuel', use: 'electricity' });
    return out;
  }

  function build(d, p) {
    const available = !!(d && typeof d === 'object' && d.air && d.energy && d.health);
    if (!available) return { id: 'airlinks', available: false, empty: EMPTY, layers: [], notYet: [], references: [] };
    const mo = months(p), tags = KIND;
    return {
      id: 'airlinks', available: true, kinds: tags, fuels: FUELS, layers: LAYERS.map((l) => ({ id: l.id, kind: l.kind, n: l.n, d: l.d })), notYet: NOT_YET,
      stations: stations(d), power: power(d), people: districts(d), months: mo, health: health(d),
      stationsAsOf: num(d.air.stationsAsOf), retrieved: d.retrievedAt || null,
      power_note: p && p.attribution ? [String(p.attribution), String(p.attributionEl || p.attribution)] : null,
      references: references(d, p, LAYERS.map((l) => l.id)),
      notChecked: Array.isArray(d.notChecked) ? d.notChecked.map(String) : [],
    };
  }
  // the electricity picture at replay time T (milliseconds): one month every STEP ms, the last month held for a moment
  const STEP = 650, HOLD = 1800;
  function at(model, T) {
    const n = model.months.length; if (!n) return { index: -1, done: true, month: null };
    const i = Math.max(0, Math.min(n - 1, Math.floor(Math.max(0, T) / STEP)));
    return { index: i, done: T >= (n - 1) * STEP + HOLD, month: model.months[i] };
  }
  const duration = (model) => (model.months.length ? (model.months.length - 1) * STEP + HOLD : 0);
  const USES = { electricity: ['Electricity by month', 'Ηλεκτρισμός ανά μήνα'], people: ['Residents', 'Κάτοικοι'], air: ['Air quality', 'Ποιότητα αέρα'], power: ['Power stations', 'Σταθμοί ηλεκτροπαραγωγής'], health: ['Health', 'Υγεία'] };
  return { build, at, duration, USES, monthText, months, safeUrl, KIND, FUELS, STEP, HOLD, EMPTY };
});
