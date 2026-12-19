'use strict';
/* The open data feed for other websites: GET /api/feed and /api/feed/<id>. Run: node tests/feed/feed_test.js (no network, port 3931, about 5 s) */
const path = require('path'), fs = require('fs'), http = require('http');
const { create, IDS } = require(path.join(__dirname, '..', '..', 'feed'));
let passed = 0, failed = 0; const ok = (c, m) => { if (c) passed++; else { failed++; console.log('FAIL: ' + m); } };
const feed = create();
const srv = http.createServer(async (req, res) => { const u = new URL(req.url, 'http://x'); if (!(await feed.handle(req, res, u))) { res.writeHead(404); res.end('nope'); } });
(async () => {
  await new Promise((r) => srv.listen(Number(process.env.FEED_TEST_PORT) || 3931, '127.0.0.1', r)); const B = 'http://127.0.0.1:' + srv.address().port;
  let r = await fetch(B + '/api/feed'); const idx = await r.json();
  ok(r.status === 200 && r.headers.get('access-control-allow-origin') === '*', 'index answers with open CORS');
  ok(idx.datasets.length === IDS.length, 'every listed dataset is in the index (' + idx.datasets.length + ')');
  ok(/attribution/i.test(idx.notice), 'the index tells the receiver to show attribution');
  ok(idx.datasets.every((d) => d.id && d.title.en && d.attribution && d.url.endsWith('/api/feed/' + d.id)), 'each entry has title, attribution and address');
  ok(idx.datasets.every((d) => d.licence || d.id === 'airlinks'), 'each entry has a licence (the combined page names its sources inside)');
  for (const id of IDS) { const x = await fetch(B + '/api/feed/' + id); const t = await x.text(); ok(x.status === 200 && t === fs.readFileSync(path.join(__dirname, '..', '..', 'fieldwork', id + '.json'), 'utf8'), id + ' is served exactly as its file'); }
  r = await fetch(B + '/api/feed/seabedgrid'); ok(r.status === 404, 'a file that is not offered gives 404');
  r = await fetch(B + '/api/feed/..%2Fserver'); ok(r.status === 404, 'a path trick gives 404');
  r = await fetch(B + '/api/feed/server'); ok(r.status === 404, 'server.js is not a dataset');
  r = await fetch(B + '/api/feed/census', { method: 'POST', body: '{}' }); ok(r.status === 405 && /GET/.test(r.headers.get('allow')), 'writing is refused');
  r = await fetch(B + '/api/feed/census', { method: 'OPTIONS' }); ok(r.status === 204 && /GET/.test(r.headers.get('access-control-allow-methods')), 'preflight answers');
  r = await fetch(B + '/api/feed/census', { method: 'HEAD' }); ok(r.status === 200 && +r.headers.get('content-length') > 100, 'HEAD gives the size');
  ok(!/sensor|student|school|password|token/i.test(JSON.stringify(idx)), 'the index names no sensor, student, school or secret');
  srv.close(); console.log(passed + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})();
