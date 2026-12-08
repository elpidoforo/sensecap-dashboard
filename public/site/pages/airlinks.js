/*
  Air, energy and health (#/airlinks): Cyprus as a pile of layers (residents, air-quality stations, power stations, health),
  a month-by-month replay of the electricity mix, the published health estimates, and the references behind every figure.
  Everything is read from files: fieldwork/airlinks.json (published figures, each marked read once or twice) and fieldwork/power.json
  (Eurostat). The page computes nothing but what the tested model (viz/airlinks-data.js) computes. Historical and published data, not live.
  The replay walks real reported months and says so. Nothing is drawn for a district that has no published figure.
*/
(function () {
  'use strict';
  const T = SC.t;
  SC.css('/site/pages/airlinks.css');
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const sv = (tag, a, parent) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (parent) parent.appendChild(e); return e; };
  const P2 = (p) => (Array.isArray(p) ? T(p[0], p[1]) : String(p == null ? '' : p));
  const isEl = () => SC.lang === 'el';
  const FUEL_COL = { O4000XBIO: '#E07F3F', RA420: '#F2D15C', RA300: '#4CCBEA', CF_R: '#5EDC8B' };
  const LIBS = ['/site/viz/airlinks-data.js'];
  const dec = (v, n) => { const s = Number(v).toFixed(n); return isEl() ? s.replace('.', ',') : s; };
  const thou = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, isEl() ? '.' : ',');

  function build(root, d, p) {
    const M = SC.viz.airlinksData, m = M.build(d, p), reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    if (!m.available) { root.append(el('p', 'al-note', P2(m.empty))); return () => {}; }
    const I = window.ISLAND; let raf = 0, dead = false;
    const tag = (k) => { const s = el('span', 'al-tag al-k-' + k, P2(M.KIND[k])); return s; };
    const grid = el('div', 'al'); root.append(grid);
    root.prepend(el('p', 'al-note', T('Published figures, not live. Each one names its source below. Moving together is not the same as one thing causing another, and this page does not claim any cause.', 'Δημοσιευμένα στοιχεία, όχι ζωντανά. Το καθένα έχει την πηγή του παρακάτω. Το να κινούνται μαζί δύο πράγματα δεν σημαίνει ότι το ένα προκαλεί το άλλο, και η σελίδα δεν ισχυρίζεται κανένα αίτιο.')));

    // ---------- the map as a pile of layers
    const c1 = el('section', 'al-card'); grid.append(c1);
    const h1 = el('h2', null, T('Cyprus, layer by layer', 'Η Κύπρος, στρώμα στρώμα')); c1.append(h1);
    c1.append(el('p', 'al-hint', T('Switch layers on and off, or spread them out into a pile to see each one on its own sheet. Names are in alphabetical order; nothing is ranked.', 'Ενεργοποιήστε ή απενεργοποιήστε στρώματα, ή απλώστε τα σε στοίβα για να δείτε το καθένα στο δικό του φύλλο. Τα ονόματα είναι αλφαβητικά· τίποτα δεν κατατάσσεται.')));
    const mg = el('div', 'al-mapgrid'); c1.append(mg);
    const side = el('div', 'al-lays'); mg.append(side);
    const right = el('div'); mg.append(right);
    const bar = el('div', 'al-stagebar'); right.append(bar);
    const spread = el('button', 'al-btn', T('Spread the layers', 'Απλώστε τα στρώματα')); spread.type = 'button'; spread.setAttribute('aria-pressed', 'false'); bar.append(spread);
    const stage = el('div', 'al-stage'); stage.dataset.spread = '0'; right.append(stage);
    const pile = el('div', 'al-pile'); stage.append(pile);
    const cap = el('p', 'al-hint'); cap.style.marginTop = '8px';
    right.append(cap); const lists = el('div', 'al-lists'); right.append(lists);
    const sheets = {}, on = {};
    const proj = (lng, lat) => (I && I.project ? I.project(lng, lat) : [0, 0]);
    m.layers.forEach((l, i) => {
      on[l.id] = true;
      const sh = el('div', 'al-sheet'); sh.style.setProperty('--i', String(i)); sh.dataset.name = P2(l.n); sh.dataset.layer = l.id; pile.append(sh); sheets[l.id] = sh;
      const s = sv('svg', { viewBox: '0 0 ' + (I ? I.W : 1000) + ' ' + (I ? I.H : 600), 'aria-hidden': 'true' }, sh);
      if (I) Object.keys(I.districts).forEach((k) => { sv('path', { d: I.districts[k], class: 'al-plate', fill: i === 0 ? '#1b3a5c' : 'none', stroke: i === 0 ? 'rgba(190,225,255,.38)' : 'none', 'stroke-width': '.6' }, s); });
      const g = sv('g', {}, s);
      const text = (x, y, t, anchor, size) => { const e = sv('text', { x, y, fill: '#EAF0F7', 'font-size': size || 17, 'text-anchor': anchor || 'start', 'font-family': 'Inter, system-ui, sans-serif', 'paint-order': 'stroke', stroke: '#06101e', 'stroke-width': '4', 'stroke-linejoin': 'round' }, g); e.textContent = t; return e; };
      if (l.id === 'people') {
        // the main town of each district marks where its number is written
        const AT = { nicosia: [33.38, 35.17, 'start', -12], limassol: [32.95, 34.74, 'middle', -22], larnaca: [33.55, 34.99, 'middle', -20], paphos: [32.42, 34.84, 'middle', -20], famagusta: [33.99, 35.22, 'middle', -14] };
        m.people.list.forEach((q) => { const a = AT[q.id]; if (!a) return; const pt = proj(a[0], a[1]); const t = text(pt[0], pt[1] + a[3], P2(q.name) + ' ' + thou(q.residents), a[2] === 'start' ? 'middle' : a[2], 16); t.setAttribute('fill', '#cfe6ff'); });
      } else if (l.id === 'air') {
        m.stations.forEach((q) => { const pt = proj(q.lng, q.lat); const c = sv('circle', { cx: pt[0], cy: pt[1], r: 6, fill: '#fff', stroke: '#0C1626', 'stroke-width': '2.5' }, g); sv('title', {}, c).textContent = P2(q.name) + (q.active2018 ? '' : T(' (not in the 2018 active list)', ' (όχι στη λίστα ενεργών του 2018)')); });
      } else if (l.id === 'power') {
        const OFF = { vasilikos: [36, 40, 'start'], dhekelia: [30, 34, 'start'], moni: [-26, 38, 'end'] };
        m.power.forEach((q) => { const pt = proj(q.lng, q.lat), r = q.co2 ? 7 + Math.sqrt(q.co2.t / 1e6) * 14 : 8; const c = sv('circle', { cx: pt[0], cy: pt[1], r, fill: 'rgba(224,127,63,.2)', stroke: '#E07F3F', 'stroke-width': '2.5' }, g);
          sv('title', {}, c).textContent = P2(q.name) + (q.co2 ? ' · ' + dec(q.co2.t / 1e6, 2) + ' Mt CO₂ ' + q.co2.year : ''); const o = OFF[q.id] || [r + 6, 4, 'start'];
          text(pt[0] + o[0], pt[1] + o[1], P2(q.name) + (q.co2 ? ' ' + dec(q.co2.t / 1e6, 2) + ' Mt CO₂' : ''), o[2], 16); });
      } else if (l.id === 'health') {
        const w = I ? I.W : 1000, h = I ? I.H : 600; const bx = w * 0.05, by = h * 0.05;
        const r = sv('rect', { x: bx, y: by, width: w * 0.46, height: 98, rx: 12, fill: 'rgba(6,16,30,.82)', stroke: '#F2A56B', 'stroke-width': '1.5', 'stroke-dasharray': '6 5' }, g);
        const hp = m.health.rows[0];
        text(bx + 14, by + 28, T('One region: all of Cyprus', 'Μία περιφέρεια: όλη η Κύπρος'), 'start', 16);
        text(bx + 14, by + 54, hp ? T(hp.deaths + ' deaths linked to fine particles, ' + hp.year, hp.deaths + ' θάνατοι από λεπτά σωματίδια, ' + hp.year) : '', 'start', 16);
        text(bx + 14, by + 80, T('No figure per district exists', 'Δεν υπάρχει αριθμός ανά επαρχία'), 'start', 16); r.setAttribute('aria-hidden', 'true');
      }
      const b = el('button', 'al-lay-b'); b.type = 'button'; b.setAttribute('aria-pressed', 'true'); const ic = el('i'); const tx = el('span'); const t1 = el('b', null, P2(l.n)); t1.append(tag(l.kind)); tx.append(t1, el('small', null, P2(l.d))); b.append(ic, tx); side.append(b);
      b.onclick = () => { on[l.id] = !on[l.id]; b.setAttribute('aria-pressed', String(on[l.id])); sh.hidden = !on[l.id]; note(); };
    });
    m.notYet.forEach((l) => { const b = el('div', 'al-lay-b'); b.style.opacity = '.7'; b.style.cursor = 'default'; const ic = el('i'); const tx = el('span'); const t1 = el('b', null, P2(l.n)); t1.append(tag(l.kind)); tx.append(t1, el('small', null, T('Not connected yet. ', 'Δεν έχει συνδεθεί ακόμη. ') + P2(l.d))); b.append(ic, tx); side.append(b); });
    function note() { const n = m.layers.filter((l) => on[l.id]).length; cap.textContent = T(n + ' of ' + m.layers.length + ' layers shown. Residents: Census 2021. Stations: national list, ' + m.stationsAsOf + '. CO₂: reported by the Electricity Authority for 2024.', n + ' από ' + m.layers.length + ' στρώματα. Κάτοικοι: Απογραφή 2021. Σταθμοί: εθνική λίστα, ' + m.stationsAsOf + '. CO₂: δηλώθηκε από την ΑΗΚ για το 2024.'); }
    note();
    spread.onclick = () => { const s = stage.dataset.spread === '1' ? '0' : '1'; stage.dataset.spread = s; spread.setAttribute('aria-pressed', String(s === '1')); spread.textContent = s === '1' ? T('Flatten the layers', 'Μαζέψτε τα στρώματα') : T('Spread the layers', 'Απλώστε τα στρώματα'); };
    // lists for people who read instead of look
    const mkList = (title, items) => { const dt = el('details'); dt.append(el('summary', null, title)); const ul = el('ul'); items.forEach((t) => ul.append(el('li', null, t))); dt.append(ul); lists.append(dt); };
    mkList(T('Air-quality stations (' + m.stations.length + ')', 'Σταθμοί ποιότητας αέρα (' + m.stations.length + ')'), m.stations.map((q) => P2(q.name) + ' · ' + q.type));
    mkList(T('Power stations (' + m.power.length + ')', 'Σταθμοί ηλεκτροπαραγωγής (' + m.power.length + ')'), m.power.map((q) => P2(q.name) + (q.mw != null ? ' · ' + q.mw + ' MW' : '') + (q.co2 ? ' · ' + dec(q.co2.t, 0).replace(/\B(?=(\d{3})+(?!\d))/g, isEl() ? '.' : ',') + ' t CO₂ ' + q.co2.year : '') + (q.secondary ? T(' · position from a secondary source', ' · θέση από δευτερεύουσα πηγή') : '')));
    mkList(T('Residents, Census 2021', 'Κάτοικοι, Απογραφή 2021'), m.people.list.map((q) => P2(q.name) + ' · ' + thou(q.residents)).concat([T('All five districts: ', 'Και οι πέντε επαρχίες: ') + thou(m.people.total)]));

    // ---------- the electricity replay
    const c2 = el('section', 'al-card'); grid.append(c2);
    const h2 = el('h2', null, T('Electricity, month by month', 'Ηλεκτρισμός, μήνα με το μήνα')); h2.append(tag('measured')); c2.append(h2);
    if (!m.months.length) { c2.append(el('p', 'al-note', T('The monthly electricity file could not be read.', 'Το αρχείο μηνιαίου ηλεκτρισμού δεν διαβάστηκε.'))); }
    else {
      c2.append(el('p', 'al-hint', T('Net electricity generated in Cyprus each month, by source, in gigawatt-hours (GWh). The replay walks through the ' + m.months.length + ' months that Eurostat has published, from ' + M.monthText(m.months[0].ym)[0] + ' to ' + M.monthText(m.months[m.months.length - 1].ym)[0] + '. It is a replay of past months, not live.', 'Καθαρή ηλεκτρική ενέργεια που παράχθηκε στην Κύπρο κάθε μήνα, ανά πηγή, σε γιγαβατώρες (GWh). Η αναπαραγωγή περνά από τους ' + m.months.length + ' μήνες που δημοσίευσε η Eurostat, από ' + M.monthText(m.months[0].ym)[1] + ' έως ' + M.monthText(m.months[m.months.length - 1].ym)[1] + '. Είναι αναπαραγωγή περασμένων μηνών, όχι ζωντανή.')));
      const rep = el('div', 'al-rep'); c2.append(rep); const lc = el('div'), rc = el('div'); rep.append(lc, rc);
      const ctl = el('div', 'al-ctl'); lc.append(ctl);
      const play = el('button', 'al-btn', T('Pause', 'Παύση')); play.type = 'button'; const again = el('button', 'al-btn', T('Replay', 'Ξανά')); again.type = 'button';
      const sl = el('input'); sl.type = 'range'; sl.min = '0'; sl.max = String(m.months.length - 1); sl.step = '1'; sl.value = '0'; sl.setAttribute('aria-label', T('Month', 'Μήνας'));
      ctl.append(play, again, sl);
      const W = 760, H = 300, base = 270, top = 14, mx = Math.max.apply(null, m.months.map((x) => x.total)), bw = (W - 40) / m.months.length;
      const ch = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'al-ch', role: 'img', 'aria-label': T('Stacked bars of monthly electricity by source. The numbers are in the table below the chart.', 'Στοιβαγμένες στήλες μηνιαίου ηλεκτρισμού ανά πηγή. Οι αριθμοί είναι στον πίνακα κάτω από το διάγραμμα.') }); lc.append(ch);
      [0, 0.25, 0.5, 0.75, 1].forEach((f) => { const y = base - (base - top) * f; sv('line', { x1: 36, x2: W, y1: y, y2: y, stroke: 'rgba(255,255,255,.1)' }, ch); const t = sv('text', { x: 32, y: y + 4, fill: '#8fa3c0', 'font-size': 10.5, 'text-anchor': 'end', 'font-family': 'ui-monospace, Menlo, monospace' }, ch); t.textContent = String(Math.round(mx * f)); });
      const bars = m.months.map((x, i) => { const g = sv('g', {}, ch); let y = base; M.FUELS.forEach((f) => { const v = x.values[f.id] || 0, h = (base - top) * v / mx; y -= h; sv('rect', { x: 40 + i * bw + 2, y, width: Math.max(1, bw - 4), height: h, fill: FUEL_COL[f.id], rx: 1.5 }, g); });
        if (i % 3 === 0) { const t = sv('text', { x: 40 + i * bw + bw / 2, y: base + 16, fill: '#8fa3c0', 'font-size': 10.5, 'text-anchor': 'middle', 'font-family': 'ui-monospace, Menlo, monospace' }, ch); t.textContent = x.ym.slice(2); } return g; });
      const cur = sv('rect', { y: top - 6, height: base - top + 10, fill: 'none', stroke: '#fff', 'stroke-width': 2, rx: 3 }, ch);
      const key = el('div', 'al-key'); M.FUELS.forEach((f) => { const s = el('span'); const i = el('i'); i.style.background = FUEL_COL[f.id]; s.append(i, document.createTextNode(P2(f.n))); key.append(s); }); lc.append(key);
      const mo = el('div', 'al-big'); const sub = el('div', 'al-sub'); const kv = el('div', 'al-kv'); const say = el('p', 'al-hint'); say.setAttribute('aria-live', 'polite'); rc.append(mo, sub, kv, say);
      const det = el('details', 'al-well'); det.append(el('summary', null, T('The same numbers as a table', 'Οι ίδιοι αριθμοί σε πίνακα'))); const tbw = el('div'); tbw.style.overflowX = 'auto'; const tb = el('table'); tb.style.cssText = 'border-collapse:collapse;font:12px ui-monospace,Menlo,monospace;width:100%'; tbw.append(tb); det.append(tbw); c2.append(det);
      const hr = el('tr'); [T('Month', 'Μήνας')].concat(M.FUELS.map((f) => P2(f.n)), [T('Total', 'Σύνολο'), T('Renewable share', 'Μερίδιο ανανεώσιμων')]).forEach((t) => { const th = el('th', null, t); th.scope = 'col'; th.style.cssText = 'text-align:right;padding:3px 6px'; hr.append(th); }); tb.append(hr);
      m.months.forEach((x) => { const tr = el('tr'); [P2(M.monthText(x.ym))].concat(M.FUELS.map((f) => (x.values[f.id] == null ? T('n/a', 'δ/υ') : dec(x.values[f.id], 1))), [dec(x.total, 1), x.share == null ? T('n/a', 'δ/υ') : Math.round(x.share * 100) + ' %']).forEach((t, k) => { const td = el(k === 0 ? 'th' : 'td', null, t); td.style.cssText = 'text-align:right;padding:3px 6px;border-bottom:1px solid rgba(125,211,252,.1)'; if (k === 0) td.scope = 'row'; tr.append(td); }); tb.append(tr); });
      const foot = el('p', 'al-hint', P2(m.power_note || ['', ''])); foot.style.marginTop = '10px'; c2.append(foot);
      let playing = !reduce.matches, T0 = 0, last = reduce.matches ? m.months.length - 1 : 0, shownI = -1, base0 = 0;
      function paint(i) { if (i === shownI) return; shownI = i; const x = m.months[i]; cur.setAttribute('x', String(40 + i * bw)); cur.setAttribute('width', String(bw));
        bars.forEach((g, k) => g.setAttribute('opacity', k <= i ? (k === i ? '1' : '.7') : '.16')); mo.textContent = P2(M.monthText(x.ym)); sub.textContent = dec(x.total, 1) + ' GWh ' + T('in total', 'συνολικά'); sl.value = String(i);
        kv.textContent = ''; M.FUELS.forEach((f) => { const dv = el('div'); dv.append(el('span', 'al-sub', P2(f.n)), el('b', null, x.values[f.id] == null ? '–' : dec(x.values[f.id], 1) + ' GWh')); kv.append(dv); });
        const dv = el('div'); dv.append(el('span', 'al-sub', T('From solar, wind and bioenergy', 'Από ηλιακή, αιολική και βιοενέργεια')), el('b', null, x.share == null ? '–' : Math.round(x.share * 100) + ' %')); kv.append(dv);
        say.textContent = T('The share is solar, wind and bioenergy added together and divided by the month\'s total. Summer months need more electricity and more oil is burned; this is a picture of the months, not an explanation of why.', 'Το μερίδιο είναι ηλιακή, αιολική και βιοενέργεια μαζί, διαιρεμένα με το σύνολο του μήνα. Τους καλοκαιρινούς μήνες χρειάζεται περισσότερος ηλεκτρισμός και καίγεται περισσότερο πετρέλαιο· αυτό είναι εικόνα των μηνών, όχι εξήγηση του γιατί.'); }
      function frame(now) { raf = 0; if (dead) return; if (playing) { if (!T0) T0 = now - base0; const S = M.at(m, now - T0); paint(S.index); last = S.index; if (S.done) { playing = false; play.textContent = T('Play', 'Αναπαραγωγή'); T0 = 0; base0 = 0; return; } raf = requestAnimationFrame(frame); } }
      const kick = () => { if (!raf && !dead) raf = requestAnimationFrame(frame); };
      play.onclick = () => { playing = !playing; play.textContent = playing ? T('Pause', 'Παύση') : T('Play', 'Αναπαραγωγή'); if (playing) { base0 = last * M.STEP; T0 = 0; kick(); } };
      again.onclick = () => { last = 0; base0 = 0; T0 = 0; playing = !reduce.matches; play.textContent = playing ? T('Pause', 'Παύση') : T('Play', 'Αναπαραγωγή'); paint(0); kick(); };
      sl.oninput = () => { playing = false; play.textContent = T('Play', 'Αναπαραγωγή'); last = Number(sl.value); paint(last); };
      paint(last); if (playing) kick();
    }

    // ---------- health
    const c3 = el('section', 'al-card'); grid.append(c3);
    const h3 = el('h2', null, T('Health: what the European estimate says', 'Υγεία: τι λέει η ευρωπαϊκή εκτίμηση')); h3.append(tag('estimate')); c3.append(h3);
    c3.append(el('p', 'al-hint', T('Deaths linked to breathing polluted air for years, as estimated by the European Environment Agency for all of Cyprus. The line on each bar is the range of the estimate. These are model estimates, not counted deaths.', 'Θάνατοι που συνδέονται με την εισπνοή ρυπασμένου αέρα επί χρόνια, όπως τους εκτιμά ο Ευρωπαϊκός Οργανισμός Περιβάλλοντος για όλη την Κύπρο. Η γραμμή σε κάθε στήλη δείχνει το εύρος της εκτίμησης. Είναι εκτιμήσεις μοντέλου, όχι καταμετρημένοι θάνατοι.')));
    const two = el('div', 'al-two'); c3.append(two); const hl = el('div'), hr2 = el('div'); two.append(hl, hr2);
    const hmax = Math.max.apply(null, m.health.rows.map((r) => r.hi == null ? r.deaths : r.hi).concat([1]));
    m.health.rows.forEach((r) => { const row = el('div', 'al-hrow'); const nm = el('span', null, P2(r.name)); const bw2 = el('div'); const b = el('div', 'al-hbar'); b.style.width = (r.deaths / hmax * 100) + '%'; if (r.lo != null && r.hi != null) { const s = el('s'); s.style.left = (r.lo / r.deaths * 100) + '%'; s.style.width = ((r.hi - r.lo) / r.deaths * 100) + '%'; s.setAttribute('aria-hidden', 'true'); b.append(s); } bw2.append(b);
      row.append(nm, bw2, el('span', 'al-sub', r.deaths + (r.lo != null ? ' (' + r.lo + '–' + r.hi + ')' : '') + ' · ' + r.year)); hl.append(row); });
    hl.append(el('div', 'al-well', P2(m.health.overlapNote)));
    if (m.health.method) hr2.append(el('div', 'al-well', P2(m.health.method.text)), el('div', 'al-well', P2(m.health.method.change)));
    const refuse = el('div', 'al-well'); refuse.style.borderColor = '#FBBF24'; refuse.append(el('b', null, T('Why there is no map of deaths by district', 'Γιατί δεν υπάρχει χάρτης θανάτων ανά επαρχία')), el('div', null, P2(m.health.noDistrict))); hr2.append(refuse);

    // ---------- references
    const c4 = el('section', 'al-card'); grid.append(c4); c4.append(el('h2', null, T('References: where every figure comes from', 'Αναφορές: από πού προέρχεται κάθε αριθμός')));
    c4.append(el('p', 'al-hint', T('Each link opens the publisher\'s own page or file. Figures were read from these pages on ' + (m.retrieved || '') + '; licence lines are as the publisher states them, or "not stated". Kleanthis did not measure any of them.', 'Κάθε σύνδεσμος ανοίγει τη σελίδα ή το αρχείο του εκδότη. Τα στοιχεία διαβάστηκαν από αυτές τις σελίδες στις ' + (m.retrieved || '') + '· οι άδειες είναι όπως τις δηλώνει ο εκδότης, ή "δεν δηλώνεται". Ο Κλεάνθης δεν μέτρησε κανένα από αυτά.')));
    const ul = el('ul', 'al-refs'); m.references.forEach((r) => { const li = el('li'); const a = el('a', null, r.name); a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; li.append(a); li.append(el('small', null, T('Used for: ', 'Χρήση: ') + P2(M.USES[r.use]) + ' · ' + T('Licence: ', 'Άδεια: ') + r.licence)); ul.append(li); }); c4.append(ul);
    if (m.notChecked.length) { const dt = el('details', 'al-well'); dt.append(el('summary', null, T('What could not be re-checked', 'Τι δεν μπόρεσε να ελεγχθεί ξανά'))); const u2 = el('ul'); m.notChecked.forEach((t) => u2.append(el('li', null, t))); dt.append(u2); c4.append(dt); }
    return () => { dead = true; if (raf) cancelAnimationFrame(raf); };
  }

  SC.register('airlinks', {
    title: ['Air, energy and health', 'Αέρας, ενέργεια και υγεία'],
    render(root) {
      root.append(SC.head({ title: T('Air, energy and health', 'Αέρας, ενέργεια και υγεία'), lede: T('Cyprus as a pile of layers: who lives where, where the air is watched, which power stations burn what, and what the European health estimate says. Every figure links to its source.', 'Η Κύπρος σε στοίβα στρωμάτων: ποιος ζει πού, πού παρακολουθείται ο αέρας, τι καίνε οι σταθμοί ηλεκτροπαραγωγής και τι λέει η ευρωπαϊκή εκτίμηση για την υγεία. Κάθε αριθμός έχει σύνδεσμο προς την πηγή του.') }));
      const host = document.createElement('div'); root.append(host); let stopFn = null, gone = false;
      const load = (list) => list.reduce((pr, s) => pr.then(() => new Promise((ok, no) => { if (document.querySelector('script[data-wl="' + s + '"]')) return ok(); const e = document.createElement('script'); e.src = s; e.dataset.wl = s; e.onload = ok; e.onerror = () => no(new Error(s)); document.head.append(e); })), Promise.resolve());
      const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      Promise.all([load(LIBS), get('/api/fieldwork/airlinks'), get('/api/fieldwork/power')]).then((r) => { if (!gone) stopFn = build(host, r[1], r[2]); })
        .catch(() => { host.textContent = T('The page could not start. Reload to try again.', 'Η σελίδα δεν μπόρεσε να ξεκινήσει. Φορτώστε ξανά.'); });
      return () => { gone = true; if (stopFn) stopFn(); };
    },
  });
})();
