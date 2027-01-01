'use strict';
/* Bakers App Analytics (laptop). Read-only: it opens a backup file made by the phone app,
   shows the dashboard, and keeps the data in memory only. No network, no storage. */
(() => {
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const sum = (a, f = x => x) => a.reduce((s, x) => s + f(x), 0);
const pad = n => String(n).padStart(2, '0');
const mkey = d => String(d || '').slice(0, 7);
const addM = (k, n) => { let [y, m] = k.split('-').map(Number); m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return y + '-' + pad(m); };
const mname = k => { const [y, m] = k.split('-'); return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' }); };
const fdate = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
const inr = n => (n < 0 ? '-' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');
const nowKey = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
const bar = p => `<svg class="bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect class="bg" width="100" height="8" rx="4"/><rect class="fg" width="${Math.max(2, Math.min(100, p))}" height="8" rx="4"/></svg>`;

let DB = null, month = '';
const sources = [];   // every monthly file that has been opened: { name, at, month, data }
let queue = [];       // locked files waiting for a password: { name, j }

/* ---------- reading the files ---------- */
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function decrypt(j, pw) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64d(j.salt), iterations: 250000 }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(j.iv) }, key, b64d(j.data)));
}
let note = '';
function gate() {
  const q = queue[0];
  $('#pwf').classList.toggle('hide', !q); if (q) { $('#pwl').textContent = 'Password for ' + q.name; }
  $('#msg').textContent = note; $('#gate').classList.toggle('hide', !q && !note);
  if (q) $('#pw').focus();
}
async function openFiles(list) {
  note = ''; const bad = [];
  for (const f of list) {
    try {
      if (f.size > 400 * 1024 * 1024) throw new Error('big');
      const j = JSON.parse(await f.text()); if (!j || !['bakers-app', 'cc-baker'].includes(j.app)) throw new Error('bad');
      if (j.enc) queue.push({ name: f.name, j }); else if (!addSource(j, f.name)) bad.push(f.name);
    } catch (e) { bad.push(f.name); }
  }
  if (bad.length) note = 'Not a Bakers App backup (or damaged): ' + bad.join(', ');
  finish();
}
const okPhotos = ph => ph && typeof ph === 'object' && !Array.isArray(ph);
function addSource(j, name) {
  const mon = /^\d{4}-\d{2}$/.test(j && j.month || '') ? j.month : '', at = (j && j.at) || '';
  let entry;
  if (j && j.kind === 'photos') { if (!okPhotos(j.photos)) return false; entry = { name, at, month: mon, data: null, photos: j.photos }; }
  else {
    const d = j && j.data;
    if (!d || d.v !== 1 || !['customers', 'orders', 'expenses'].every(k => Array.isArray(d[k]))) return false;
    entry = { name, at, month: mon, data: d, photos: okPhotos(j.photos) ? j.photos : null };   // older backups carry their photos inside
  }
  const i = sources.findIndex(x => x.name === name && x.at === at); if (i >= 0) sources.splice(i, 1);
  sources.push(entry); return true;
}
const hasData = () => sources.some(x => x.data);
function finish() {
  if (hasData()) { merge(); show(); }
  else if (sources.length) { backToLanding(); note = note || 'Photos are loaded. Now add the monthly data file (the one without “_photos” in its name).'; }
  gate();
}
/* Every data file is a full snapshot. Files are combined record by record: when the same
   customer / order / expense is in several files, the newest file wins. Older files keep
   anything you have since deleted on the phone, so your history is never lost. */
let PH = {};
function merge() {
  const maps = { customers: new Map(), orders: new Map(), expenses: new Map() }; PH = {};
  [...sources].sort((a, b) => String(a.at).localeCompare(String(b.at))).forEach(s => {
    if (s.photos) for (const [id, u] of Object.entries(s.photos)) if (typeof u === 'string' && u.startsWith('data:image/')) PH[id] = u;
    if (s.data) for (const k of Object.keys(maps)) for (const r of s.data[k]) if (r && typeof r === 'object') maps[k].set(r.id != null ? String(r.id) : JSON.stringify(r), r);
  });
  const dataSrc = sources.filter(x => x.data), newest = dataSrc.reduce((a, b) => String(a.at) >= String(b.at) ? a : b);
  DB = { shop: (newest.data.settings && newest.data.settings.shop) || 'My Bakery', customers: [...maps.customers.values()], orders: [...maps.orders.values()], expenses: [...maps.expenses.values()] };
  DB.orders.forEach(o => { o.pay = Array.isArray(o.pay) ? o.pay : []; });
}
function backToLanding() {
  DB = null; $('#dash').innerHTML = ''; $('#dash').classList.add('hide'); $('#hdr').classList.add('hide'); $('#land').classList.remove('hide');
  $('#sub').textContent = 'Open your monthly backup files to see your dashboard';
}
function show() {
  const have = months(); if (!have.includes(month)) month = have.includes(nowKey()) ? nowKey() : (have[0] || nowKey());
  $('#land').classList.add('hide'); $('#dash').classList.remove('hide'); $('#hdr').classList.remove('hide');
  render();
}
const fileDate = at => at ? new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'date unknown';
function filesCard() {
  const list = [...sources].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const what = x => (x.data ? x.data.orders.length + ' orders' : '') + (x.data && x.photos ? ' · ' : '') + (x.photos ? Object.keys(x.photos).length + ' photos' : '');
  return `<div class="card wide noprint"><h3>Files in this view (${sources.length})</h3>${list.map(s => `<div class="item"><div><b>${esc(s.name)}</b><small>${s.month ? esc(mname(s.month)) + ' · ' : ''}saved ${esc(fileDate(s.at))} · ${what(s)}</small></div><button class="btn sec" data-act="rm" data-i="${sources.indexOf(s)}" type="button">Remove</button></div>`).join('')}<p class="note">Add each new monthly file, and its “_photos” file, with “+ Add month file”. If the same order is in two files, the newer file is used.</p></div>`;
}
let showPh = false;
function photosCard(mk, ords) {
  const withP = ords.filter(o => [...(o.refs || []).map(r => r.id), ...(o.after || [])].length);
  const loaded = Object.keys(PH).length, head = `<h3>Photos · ${esc(mname(mk))}</h3>`;
  if (!withP.length) return `<div class="card wide noprint">${head}<div class="empty">No photos on this month’s orders.</div></div>`;
  if (!loaded) return `<div class="card wide noprint">${head}<div class="empty">${withP.length} order${withP.length > 1 ? 's' : ''} have photos. Add the matching “_photos” file with “+ Add month file” to see them.</div></div>`;
  if (!showPh) return `<div class="card wide noprint">${head}<div class="row2"><span>${withP.length} order${withP.length > 1 ? 's' : ''} with photos. Hidden until you ask, so nobody sees customer pictures by accident.</span><button class="btn" data-act="showph" type="button">Show photos</button></div></div>`;
  const pic = (id, cap, alt) => PH[id] ? `<figure class="ph"><img class="pimg" data-act="zoom" src="${PH[id]}" alt="${esc(alt)}">${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>` : `<figure class="ph miss"><div class="pimg">Photo not in the loaded files</div></figure>`;
  return `<div class="card wide noprint">${head}<div class="row2"><span>Click a photo to enlarge it.</span><button class="btn sec" data-act="hideph" type="button">Hide photos</button></div>${withP.map(o => `<div class="porder"><b>${esc(cust(o.custId).name)} · ${esc(o.cake)}</b><small>${fdate(o.delivery)}</small>
    ${(o.refs || []).length ? `<h4>Customer’s photos and instructions</h4><div class="pgrid">${o.refs.map(r => pic(r.id, r.ins, 'Customer reference photo')).join('')}</div>` : ''}
    ${(o.after || []).length ? `<h4>Finished cake</h4><div class="pgrid">${o.after.map(id => pic(id, '', 'Finished cake photo')).join('')}</div>` : ''}</div>`).join('')}</div>`;
}

/* ---------- maths (same rules as the phone app) ---------- */
const paid = o => sum(o.pay, p => num(p.amt));
const bal = o => num(o.price) - paid(o);
const live = o => o.status !== 'cancelled';
const cust = id => DB.customers.find(c => c.id === id) || { name: 'Unknown' };
function months() { const s = new Set([nowKey()]); DB.orders.forEach(o => { s.add(mkey(o.date)); o.pay.forEach(p => s.add(mkey(p.date))); }); DB.expenses.forEach(e => s.add(mkey(e.date))); return [...s].filter(k => /^\d{4}-\d{2}$/.test(k)).sort().reverse(); }
function stats(mk) {
  const pays = DB.orders.flatMap(o => o.pay).filter(p => mkey(p.date) === mk), exps = DB.expenses.filter(e => mkey(e.date) === mk);
  const inn = sum(pays, p => num(p.amt)), out = sum(exps, e => num(e.amt)), ords = DB.orders.filter(o => live(o) && mkey(o.date) === mk), m = {};
  ords.forEach(o => { const c = m[o.cake] || (m[o.cake] = { name: o.cake, n: 0, rev: 0, kg: 0 }); c.n++; c.rev += num(o.price); c.kg += num(o.weight); });
  const cakes = Object.values(m).sort((a, b) => b.n - a.n || b.rev - a.rev);
  const big = ords.slice().sort((a, b) => num(b.weight) - num(a.weight) || num(b.price) - num(a.price))[0];
  return { inn, out, profit: inn - out, ords, cakes, big, sales: sum(ords, o => num(o.price)), pays, exps };
}
const group = (arr, key, val) => { const m = {}; arr.forEach(x => { const k = key(x) || 'Other'; m[k] = (m[k] || 0) + val(x); }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };

/* ---------- drawing ---------- */
function chart12(mk) {
  const data = Array.from({ length: 12 }, (_, i) => { const m = addM(mk, i - 11), s = stats(m); return { m, i: s.inn, o: s.out }; });
  const mx = Math.max(1, ...data.flatMap(d => [d.i, d.o])), W = 840, H = 240, base = 205, bh = 170, gw = W / 12;
  let g = '';
  data.forEach((d, k) => {
    const x = k * gw + 8, w = (gw - 16) / 2, hi = d.i / mx * bh, ho = d.o / mx * bh;
    g += `<rect class="bin" x="${x}" y="${base - hi}" width="${w}" height="${hi}" rx="3"><title>${esc(mname(d.m))}: in ${inr(d.i)}</title></rect><rect class="bout" x="${x + w + 2}" y="${base - ho}" width="${w}" height="${ho}" rx="3"><title>${esc(mname(d.m))}: out ${inr(d.o)}</title></rect><text x="${k * gw + gw / 2}" y="228" class="ax">${esc(mname(d.m).split(' ')[0])}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Money in and money out for the last twelve months">${g}</svg><div class="legend"><span><i class="dot i"></i>Money in</span><span><i class="dot o"></i>Money out</span></div>`;
}
const rows = (list, fmt) => { const mx = Math.max(1, ...list.map(x => x[1])); return list.map(([n, v]) => `<div class="rank"><div class="row"><span>${esc(n)}</span><small>${fmt(v)}</small></div>${bar(v / mx * 100)}</div>`).join('') || '<div class="empty">Nothing yet.</div>'; };

function render() {
  const s = stats(month), all = DB.orders.filter(live), outstanding = sum(all, o => Math.max(0, bal(o)));
  const have = months(), star = s.cakes[0];
  const allCakes = group(all, o => o.cake, () => 1).slice(0, 8), exp = group(s.exps, e => e.cat, e => num(e.amt));
  const method = group(s.pays, p => p.method, p => num(p.amt));
  const spenders = group(all, o => cust(o.custId).name, o => paid(o)).slice(0, 6);
  const revs = DB.orders.filter(o => o.review), avg = revs.length ? sum(revs, o => num(o.review.stars)) / revs.length : 0;
  const up = DB.orders.filter(o => !['delivered', 'cancelled'].includes(o.status)).sort((a, b) => String(a.delivery).localeCompare(String(b.delivery))).slice(0, 6);
  const i = have.indexOf(month);
  const latest = sources.reduce((a, b) => String(a.at) >= String(b.at) ? a : b);
  $('#sub').textContent = DB.shop + ' · ' + sources.length + ' file' + (sources.length > 1 ? 's' : '') + ' · latest saved ' + fileDate(latest.at);
  $('#dash').innerHTML = `
  <div class="monthbar"><button class="iconbtn" data-act="mprev" aria-label="Previous month"${i >= have.length - 1 ? ' disabled' : ''}>‹</button>
    <label class="sr" for="mSel">Month</label><select id="mSel">${have.map(m => `<option value="${m}"${m === month ? ' selected' : ''}>${esc(mname(m))}</option>`).join('')}</select>
    <button class="iconbtn" data-act="mnext" aria-label="Next month"${i <= 0 ? ' disabled' : ''}>›</button></div>
  <div class="kpis">
    <div class="kpi"><small>Money in</small><b class="in">${inr(s.inn)}</b></div>
    <div class="kpi"><small>Money out</small><b class="out">${inr(s.out)}</b></div>
    <div class="kpi"><small>Profit</small><b class="${s.profit < 0 ? 'out' : 'in'}">${inr(s.profit)}</b></div>
    <div class="kpi"><small>Orders</small><b>${s.ords.length}</b></div>
    <div class="kpi"><small>Average order</small><b>${s.ords.length ? inr(s.sales / s.ords.length) : '—'}</b></div>
    <div class="kpi"><small>Still to collect</small><b class="out">${inr(outstanding)}</b></div></div>
  <div class="cols">
    ${star ? `<div class="star"><div class="big">👑</div><small>Trending cake · ${esc(mname(month))}</small><div class="name">${esc(star.name)}</div><div>${star.n} order${star.n > 1 ? 's' : ''} · ${inr(star.rev)} · ${star.kg} kg</div></div>` : `<div class="card empty">No orders in ${esc(mname(month))}.</div>`}
    <div class="card"><small>🎂 Biggest cake · ${esc(mname(month))}</small>${s.big ? `<div class="bigcake"><b>${esc(s.big.cake)} · ${esc(s.big.weight)} kg</b><div>${esc(cust(s.big.custId).name)}</div><div class="in"><b>${inr(num(s.big.price))}</b></div></div>` : '<div class="empty">No orders.</div>'}</div></div>
  <div class="card wide"><h3>Money in vs out · last 12 months</h3>${chart12(month)}</div>
  <div class="cols">
    <div class="card"><h3>Cake popularity · ${esc(mname(month))}</h3>${rows(s.cakes.map(c => [c.name, c.n]), v => v + ' orders')}</div>
    <div class="card"><h3>Best sellers · all time</h3>${rows(allCakes, v => v + ' orders')}</div>
    <div class="card"><h3>Where the money went · ${esc(mname(month))}</h3>${rows(exp, inr)}</div>
    <div class="card"><h3>How customers paid · ${esc(mname(month))}</h3>${rows(method, inr)}</div>
    <div class="card"><h3>Top customers · paid so far</h3>${rows(spenders, inr)}</div>
    <div class="card"><h3>Customer reviews</h3>${revs.length ? `<div class="row"><b class="stars" role="img" aria-label="${avg.toFixed(1)} out of 5">${stars(Math.round(avg))}</b><b>${avg.toFixed(1)} out of 5 · ${revs.length} review${revs.length > 1 ? 's' : ''}</b></div>${[5, 4, 3, 2, 1].map(n => { const k = revs.filter(o => num(o.review.stars) === n).length; return `<div class="rank"><div class="row"><span>${n} ★</span><small>${k}</small></div>${bar(k / revs.length * 100)}</div>`; }).join('')}` : '<div class="empty">No reviews yet.</div>'}</div></div>
  <div class="card wide"><h3>Coming up</h3>${up.map(o => `<div class="item"><div><b>${esc(cust(o.custId).name)} · ${esc(o.cake)}</b><small>${fdate(o.delivery)} · ${esc(o.status)}</small></div><b>${bal(o) > 0 ? 'Due ' + inr(bal(o)) : 'Paid ✓'}</b></div>`).join('') || '<div class="empty">No pending deliveries.</div>'}</div>
  ${photosCard(month, s.ords)}
  ${filesCard()}
  <p class="note">Read-only view. To bring in newer numbers, save this month’s file on your phone and add it here.</p>`;
}

/* ---------- events ---------- */
['#f', '#f2'].forEach(id => $(id).addEventListener('change', e => { if (e.target.files.length) openFiles([...e.target.files]); e.target.value = ''; }));
$('#pwf').addEventListener('submit', async e => {
  e.preventDefault(); const q = queue[0]; if (!q) return;
  try {
    const j = JSON.parse(await decrypt(q.j, $('#pw').value)); $('#pw').value = '';
    if (!addSource(j, q.name)) { queue.shift(); note = 'Damaged file: ' + q.name; } else { queue.shift(); note = ''; }
    finish();
  } catch (err) { note = 'Wrong password or damaged file.'; gate(); }
});
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]'); if (!t || t.disabled) return; const a = t.dataset.act, have = DB ? months() : [];
  if (a === 'mprev') { month = have[have.indexOf(month) + 1] || month; render(); }
  if (a === 'mnext') { month = have[have.indexOf(month) - 1] || month; render(); }
  if (a === 'print') window.print();
  if (a === 'add') $('#f2').click();
  if (a === 'skip') { queue.shift(); $('#pw').value = ''; note = ''; finish(); }
  if (a === 'showph') { showPh = true; render(); }
  if (a === 'hideph') { showPh = false; render(); }
  if (a === 'zoom') t.classList.toggle('big');
  if (a === 'rm') { const i = +t.dataset.i; if (sources[i]) sources.splice(i, 1); if (!sources.length) reset(); else { note = ''; finish(); } }
  if (a === 'again') reset();
});
function reset() {
  DB = null; PH = {}; showPh = false; sources.length = 0; queue = []; note = ''; $('#pw').value = '';
  $('#dash').innerHTML = ''; $('#dash').classList.add('hide'); $('#hdr').classList.add('hide'); $('#land').classList.remove('hide');
  $('#sub').textContent = 'Open your monthly backup files to see your dashboard'; gate();
}
document.addEventListener('change', e => { if (e.target.id === 'mSel') { month = e.target.value; render(); } });
['dragover', 'drop'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); if (ev === 'drop' && e.dataTransfer.files.length) openFiles([...e.dataTransfer.files]); }));
})();
