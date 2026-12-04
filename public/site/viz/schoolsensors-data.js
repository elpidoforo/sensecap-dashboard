/* Sensors by school: the model behind the panel on the City board. Pure, no DOM. Tested: node tests/viz/schoolsensors_test.js

   A reviewer saw "9 of 14 sensors online" beside "no reading" at every school and could not tell how the two fit.
   This model says, for the reading chosen on the map, which sensors belong to which school, which of them sent that
   reading in the fresh window, and, when a school has none, the plain reason. It also lists the sensors that are
   linked to no school: they count as online but stand in no school's column.

   build(input) -> model
     input.schools : [{ id, name: [en, el] }]
     input.cat     : { id, name: [en, el] }                        the chosen reading
     input.freshH  : hours a value stays "fresh" (the board uses 3)
     input.devices : [{ name, school (id or null), state ('on'|'quiet'|'off'), seen (ms or 0),
                        kinds: [[en, el], ...]                      what the sensor measures, as words
                        has (true when it measures the chosen reading), value: { v, t } or null (a fresh value of it) }]
   Nothing is averaged here: the board's own tested path gives the number of a column. This model only counts and explains.
   A sensor's place is never read or shown. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.SC = root.SC || {}; root.SC.viz = root.SC.viz || {}; root.SC.viz.schoolSensorsData = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STATES = ['on', 'quiet', 'off'];
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

  function sensor(d) {
    const state = STATES.indexOf(d && d.state) >= 0 ? d.state : 'off';
    const seen = d && typeof d.seen === 'number' && isFinite(d.seen) && d.seen > 0 ? d.seen : 0;
    const value = d && d.value && typeof d.value.v === 'number' && isFinite(d.value.v) && typeof d.value.t === 'number' && isFinite(d.value.t) ? { v: d.value.v, t: d.value.t } : null;
    return { name: String((d && d.name) || '').slice(0, 60) || '?', state, seen, has: !!(d && d.has), value, kinds: Array.isArray(d && d.kinds) ? d.kinds.filter((k) => Array.isArray(k) && k.length === 2).slice(0, 4) : [] };
  }
  const order = (a, b) => STATES.indexOf(a.state) - STATES.indexOf(b.state) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

  // why a school has no value of the chosen reading
  function reasonOf(list, cat, freshH) {
    const c = cat.name;
    if (!list.length) return { code: 'none-linked', text: ['No sensor is linked to this school.', 'Κανένας αισθητήρας δεν είναι συνδεδεμένος με αυτό το σχολείο.'] };
    const meas = list.filter((s) => s.has), on = list.filter((s) => s.state === 'on');
    if (!meas.length) {
      return { code: 'none-measure', text: [
        'None of its ' + plural(list.length, 'sensor', 'sensors') + ' measures ' + c[0] + (on.length ? ', although ' + on.length + ' ' + (on.length === 1 ? 'is' : 'are') + ' online.' : '.'),
        (list.length === 1 ? 'Ο αισθητήρας του δεν μετρά ' : 'Κανένας από τους ' + list.length + ' αισθητήρες του δεν μετρά ') + c[1] + (on.length ? ', αν και ' + on.length + ' είναι σε λειτουργία.' : '.')] };
    }
    const measOn = meas.filter((s) => s.state === 'on');
    if (!measOn.length) {
      const last = meas.reduce((m, s) => Math.max(m, s.seen), 0);
      const others = on.length;
      return { code: 'measure-offline', last, text: [
        (meas.length === 1 ? 'The sensor that measures ' + c[0] + ' is' : 'The ' + meas.length + ' sensors that measure ' + c[0] + ' are') + ' not online' + (others ? '; the ' + plural(others, 'online sensor measures', 'online sensors measure') + ' other things.' : '.'),
        (meas.length === 1 ? 'Ο αισθητήρας που μετρά ' + c[1] + ' δεν είναι' : 'Οι ' + meas.length + ' αισθητήρες που μετρούν ' + c[1] + ' δεν είναι') + ' σε λειτουργία' + (others ? '· ' + (others === 1 ? 'ο 1 αισθητήρας σε λειτουργία μετρά' : 'οι ' + others + ' αισθητήρες σε λειτουργία μετρούν') + ' άλλα μεγέθη.' : '.')] };
    }
    return { code: 'stale', text: [
      plural(measOn.length, 'sensor that measures', 'sensors that measure') + ' ' + c[0] + ' ' + (measOn.length === 1 ? 'is' : 'are') + ' online, but sent no ' + c[0] + ' value in the last ' + freshH + ' hours.',
      (measOn.length === 1 ? '1 αισθητήρας που μετρά ' + c[1] + ' είναι' : measOn.length + ' αισθητήρες που μετρούν ' + c[1] + ' είναι') + ' σε λειτουργία, αλλά δεν έστειλε τιμή ' + c[1] + ' τις τελευταίες ' + freshH + ' ώρες.'] };
  }

  function build(input) {
    const inp = input || {};
    const cat = inp.cat && Array.isArray(inp.cat.name) ? { id: String(inp.cat.id), name: inp.cat.name } : { id: '', name: ['this reading', 'αυτή τη μέτρηση'] };
    const freshH = typeof inp.freshH === 'number' && inp.freshH > 0 ? inp.freshH : 3;
    const schools = Array.isArray(inp.schools) ? inp.schools.filter((s) => s && s.id) : [];
    const ids = schools.map((s) => s.id);
    const all = (Array.isArray(inp.devices) ? inp.devices : []).map((d) => Object.assign(sensor(d), { school: d && ids.indexOf(d.school) >= 0 ? d.school : null }));
    const count = (list) => ({ n: list.length, on: list.filter((s) => s.state === 'on').length });
    const rows = schools.map((s) => {
      const list = all.filter((x) => x.school === s.id).sort(order);
      const withValue = list.filter((x) => x.value);
      const newest = withValue.reduce((m, x) => Math.max(m, x.value.t), 0);
      return Object.assign({ id: s.id, name: s.name, sensors: list, withValue: withValue.length, newest, reason: withValue.length ? null : reasonOf(list, cat, freshH) }, count(list));
    });
    const loose = all.filter((x) => x.school === null).sort(order);
    const total = count(all);
    const parts = rows.map((r) => r.on), looseOn = count(loose).on;
    const sum = parts.reduce((a, b) => a + b, 0) + looseOn;
    // the line that ties the ring ("N of M online") to the columns
    const tally = [
      total.on + ' of ' + total.n + ' online = ' + (parts.length ? parts.join(' + ') + ' at the schools' : '0 at the schools') + ' + ' + looseOn + ' linked to no school.',
      total.on + ' από ' + total.n + ' σε λειτουργία = ' + (parts.length ? parts.join(' + ') + ' στα σχολεία' : '0 στα σχολεία') + ' + ' + looseOn + ' χωρίς σχολείο.'];
    return { cat, freshH, rows, loose: Object.assign({ sensors: loose }, count(loose)), total, sumOk: sum === total.on, tally,
      schoolsWithValue: rows.filter((r) => r.withValue).length };
  }

  return { build, reasonOf, STATES };
});
