// Sensors by school (City board panel): the model. Run: node tests/viz/schoolsensors_test.js
'use strict';
const path = require('path');
const D = require(path.join(__dirname, '../../public/site/viz/schoolsensors-data.js'));
let pass = 0, fail = 0; const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } };
const pairOk = (p) => Array.isArray(p) && p.length === 2 && p.every((s) => typeof s === 'string' && s.length > 0 && !/[«»—]/.test(s));
// made-up sensors (Demo data, only for the test)
const NOW = Date.UTC(2026, 11, 4, 10, 0), H = 3600000;
const TH = [['temperature', 'θερμοκρασία'], ['humidity', 'υγρασία']], CO = [['CO2', 'CO2']];
const schools = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: ['School ' + id, 'Σχολείο ' + id] }));
const dev = (name, school, state, has, value, seen, kinds) => ({ name, school, state, has, value: value == null ? null : { v: value, t: NOW - 600000 }, seen: seen == null ? NOW : seen, kinds: kinds || (has ? CO : TH) });
const devices = [
  dev('A room', 'a', 'on', true, 612), dev('A car', 'a', 'on', false, null), dev('A old', 'a', 'off', false, null, NOW - 50 * H),
  dev('B car 1', 'b', 'on', false, null), dev('B car 2', 'b', 'on', false, null),
  dev('C room', 'c', 'quiet', true, null, NOW - 5 * H), dev('C car', 'c', 'on', false, null),
  dev('D room', 'd', 'on', true, null),
  dev('Loose 1', null, 'on', false, null), dev('Loose 2', 'zz', 'on', true, 700), dev('Loose 3', null, 'off', false, null, 0)];
const m = D.build({ schools, cat: { id: 'co2', name: ['CO2', 'CO2'] }, freshH: 3, devices });
const row = (id) => m.rows.find((r) => r.id === id);
ok(m.rows.length === 5 && m.rows.map((r) => r.id).join() === 'a,b,c,d,e', 'one row per school, in the order given');
ok(row('a').n === 3 && row('a').on === 2 && row('a').withValue === 1 && row('a').reason === null && row('a').newest === NOW - 600000, 'a school with a fresh value: counts, no reason, time of the newest value');
ok(row('a').sensors.map((s) => s.state).join() === 'on,on,off', 'sensors are listed online first');
ok(row('b').reason.code === 'none-measure' && /None of its 2 sensors measures CO2, although 2 are online\./.test(row('b').reason.text[0]), 'online sensors that do not measure the reading: said so');
ok(row('c').reason.code === 'measure-offline' && row('c').reason.last === NOW - 5 * H && /The sensor that measures CO2 is not online; the 1 online sensor measures other things\./.test(row('c').reason.text[0]), 'the measuring sensor is quiet: said so, with when it was last seen');
ok(row('d').reason.code === 'stale' && /1 sensor that measures CO2 is online, but sent no CO2 value in the last 3 hours\./.test(row('d').reason.text[0]), 'online and measuring but no fresh value: said so');
ok(row('e').n === 0 && row('e').reason.code === 'none-linked', 'a school with no sensor linked: said so');
ok(m.loose.n === 3 && m.loose.on === 2 && m.loose.sensors.some((s) => s.name === 'Loose 2'), 'a sensor of no school, or of an unknown school, is listed as linked to no school');
ok(m.total.n === 11 && m.total.on === 8 && m.sumOk, 'the online sensors of the schools and of no school add up to the total');
ok(/^8 of 11 online = 2 \+ 2 \+ 1 \+ 1 \+ 0 at the schools \+ 2 linked to no school\.$/.test(m.tally[0]) && /^8 από 11 σε λειτουργία = /.test(m.tally[1]), 'the tally line ties the ring to the columns');
ok(m.schoolsWithValue === 1, 'schools with a value are counted');
ok(m.rows.every((r) => pairOk(r.name) && (!r.reason || pairOk(r.reason.text))) && pairOk(m.tally), 'every string is an [en, el] pair, no guillemets');
// a value never counts when it is not a number; an unknown state is "off"; nothing given gives an empty, honest model
const odd = D.build({ schools: [schools[0]], cat: { id: 'co2', name: ['CO2', 'CO2'] }, devices: [{ name: 'X', school: 'a', state: 'banana', has: true, value: { v: 'x', t: NOW } }] });
ok(odd.rows[0].withValue === 0 && odd.rows[0].sensors[0].state === 'off' && odd.rows[0].reason.code === 'measure-offline', 'a value that is not a number is no value; an unknown state is offline');
const none = D.build();
ok(none.rows.length === 0 && none.total.n === 0 && none.sumOk && none.freshH === 3 && pairOk(none.tally), 'no input: an empty model, nothing invented');
const two = D.build({ schools: [schools[0]], cat: { id: 'co2', name: ['CO2', 'CO2'] }, devices: [dev('r1', 'a', 'off', true, null, NOW - 30 * H), dev('r2', 'a', 'quiet', true, null, NOW - 2 * H)] });
ok(/The 2 sensors that measure CO2 are not online\.$/.test(two.rows[0].reason.text[0]) && two.rows[0].reason.last === NOW - 2 * H, 'two measuring sensors offline: plural, newest last-seen kept');
console.log('schoolsensors: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
