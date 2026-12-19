'use strict';
/* A public, read-only data feed for other websites (for example a site built on ChatGPT) that want to show Kleanthis data.
   GET /api/feed        the list of datasets: id, title, what it says, licence, attribution, source, when it was retrieved, size, address
   GET /api/feed/<id>   one dataset, exactly as the file in fieldwork/ (the same file the Kleanthis pages read)
   Only the published fieldwork files are offered (public statistics and open data, each with its licence). No sensor, school, student or account data.
   Any website may read it (CORS), GET and HEAD only. Every answer carries the licence and attribution that the receiving site must show. */
const fs = require('fs'), path = require('path');
const IDS = ['aeronet', 'airlinks', 'arakapas', 'census', 'coast', 'crossings', 'drought', 'ev', 'flood', 'gases', 'power', 'reservoir', 'seaarrivals', 'seafreight', 'seanational', 'verifiedno2', 'weather'];
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', 'X-Content-Type-Options': 'nosniff' };
const NOTICE = 'Each dataset has its own licence and attribution. Show the attribution and licence of every dataset you display, and say when you changed the data. Do not present estimates or model results as measurements.';
const text = (v, lang) => (Array.isArray(v) ? (v[lang === 'el' ? 1 : 0] || v[0]) : v) || null;
function create(opts) {
  const dir = (opts && opts.dir) || path.join(__dirname, 'fieldwork');
  const read = async (id) => fs.promises.readFile(path.join(dir, id + '.json'));
  async function index(base) {
    const out = [];
    for (const id of IDS) {
      let buf, d; try { buf = await read(id); d = JSON.parse(buf.toString()); } catch (e) { continue; }
      out.push({ id, title: { en: text(d.title, 'en'), el: text(d.title, 'el') }, licence: d.licence || null, attribution: d.attribution || (id === 'airlinks' ? 'Several published sources; each figure names its source inside the file (see its references).' : null), sourceUrl: d.sourceUrl || null, retrievedAt: d.retrievedAt || null, bytes: buf.length, url: base + '/api/feed/' + id });
    }
    return { name: 'Kleanthis data feed', language: ['en', 'el'], notice: NOTICE, datasets: out };
  }
  async function handle(req, res, url) {
    const m = /^\/api\/feed(?:\/([a-z0-9]+))?\/?$/.exec(url.pathname);
    if (!m) return false;
    if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return true; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, Object.assign({ Allow: 'GET, HEAD, OPTIONS' }, CORS)); res.end(); return true; }
    const send = (code, body, extra) => { const b = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body)); res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': code === 200 ? 'public, max-age=300' : 'no-store', 'Content-Length': b.length }, CORS, extra)); res.end(req.method === 'HEAD' ? undefined : b); return true; };
    if (!m[1]) { const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0], host = req.headers['x-forwarded-host'] || req.headers.host || ''; return send(200, await index(proto + '://' + host)); }
    if (!IDS.includes(m[1])) return send(404, { error: 'not found', datasets: 'GET /api/feed lists them' });
    let buf; try { buf = await read(m[1]); } catch (e) { return send(404, { error: 'not found' }); }
    return send(200, buf, { 'X-Data-Notice': 'Show the dataset attribution and licence; see /api/feed' });
  }
  return { handle, index, IDS };
}
module.exports = { create, IDS };
