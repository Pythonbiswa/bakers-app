'use strict';
/* Bakers App – a private, on-device CRM for a home cake baker.
   - All data lives in this phone's browser storage. Nothing is uploaded anywhere.
   - No third-party code. The only optional network call is a read-only YouTube search (Settings > key). */
(() => {
const KEY = 'bka_data_v1';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const sum = (a, f = x => x) => a.reduce((s, x) => s + f(x), 0);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const isoD = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => isoD(new Date());
const mkey = d => String(d || '').slice(0, 7);
const addM = (k, n) => { let [y, m] = k.split('-').map(Number); m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return y + '-' + pad(m); };
const mname = k => { const [y, m] = k.split('-'); return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' }); };
const fdate = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
const inr = n => (n < 0 ? '-' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');
const ftime = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return ((h + 11) % 12 + 1) + ':' + pad(m) + (h >= 12 ? ' PM' : ' AM'); };
const waNum = p => { const d = String(p || '').replace(/\D/g, ''); return d.length === 10 ? '91' + d : d.length === 11 && d[0] === '0' ? '91' + d.slice(1) : d; };
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB';

const STATUS = ['new', 'confirmed', 'baking', 'ready', 'delivered', 'cancelled'];
const CAKES = ['Chocolate Truffle', 'Black Forest', 'Red Velvet', 'Butterscotch', 'Pineapple', 'Fresh Fruit', 'Rasmalai', 'Photo Cake', 'Custom Cake'];
const EXP_CATS = ['Ingredients', 'Packaging', 'Gas / Electricity', 'Delivery', 'Equipment', 'Marketing', 'Other'];
const NOTE_FIELDS = [['flavour', 'Flavour'], ['size', 'Size / servings'], ['theme', 'Theme / design'], ['colours', 'Colours'], ['msg', 'Message on cake'], ['allergy', 'Allergies / eggless'], ['topper', 'Toppers / extras'], ['budget', 'Budget']];

/* ---------- storage ---------- */
const defaults = () => ({ v: 1, settings: { shop: '', logo: '', color: 'purple', owner: '', phone: '', upi: '', address: '', fssai: '', gst: 0, invNo: 0, pinHash: '', pinSalt: '', yt: '', demo: false, dayMax: 10, days: {} }, customers: [], orders: [], expenses: [], invoices: [], notes: [], trends: [] });
function load() {
  try { const j = JSON.parse(localStorage.getItem(KEY)); if (j && j.v === 1) { const d = defaults(); const r = { ...d, ...j, settings: { ...d.settings, ...j.settings } }; if (['sign', 'menu', 'orderUrl'].some(k => k in (j.settings || {}))) { delete r.settings.sign; delete r.settings.menu; delete r.settings.orderUrl; try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (e) { /* keep going */ } } return r; } } catch (e) { /* fall through to fresh data */ }
  return defaults();
}
let DB = load();
/* ---------- each baker's own name, logo and colour ---------- */
const THEMES = { purple: ['Purple', '#5b1fa0', '#7a2fc0', '#e0489a'], pink: ['Pink', '#8e1450', '#b82568', '#e8590c'], red: ['Red', '#8a1414', '#b3262b', '#e0563f'], orange: ['Orange', '#8f3a06', '#b34a08', '#d9861a'], brown: ['Chocolate', '#4a2716', '#7a4526', '#c9772f'], green: ['Green', '#14532d', '#1f7a45', '#7a9e1f'], teal: ['Teal', '#0b4f55', '#0f757d', '#2b9c8f'], blue: ['Blue', '#1c3f8f', '#2b5fc4', '#3f9ad9'] };
const LOGO_OK = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, shopName = () => DB.settings.shop || 'My Bakery', OWN = /^#[0-9a-f]{6}#[0-9a-f]{6}$/, colourOk = k => Object.hasOwn(THEMES, k) || OWN.test(k) ? k : 'purple', theme = k => Object.hasOwn(THEMES, k) ? THEMES[k] : OWN.test(k) ? ['Match my logo', mix(k.slice(0, 7), 0.28, 0), k.slice(0, 7), k.slice(7)] : THEMES.purple;
const mix = (h, k, to = 255) => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, '0')).join('');
const light = h => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/* darker until white words on it are easy to read */
const readable = (h, want) => { while (1.05 / (light(h) + 0.05) < want) h = mix(h, 0.06, 0); return h; };
/* a soft pastel would turn grey when darkened, so it gets some of its colour back first */
const vivid = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hi = Math.max(...c), s = (hi - Math.min(...c)) / hi, k = Math.max(1, 0.68 / s); return '#' + c.map(v => Math.round(Math.max(0, hi - (hi - v) * k)).toString(16).padStart(2, '0')).join(''); };
/* the logo's strongest colour runs the app, its second colour is the accent. White, grey and black are skipped. */
function logoColours(img) {
  const N = 72, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, N, N);
  const p = x.getImageData(0, 0, N, N).data, bins = Array.from({ length: 24 }, () => [0, 0, 0, 0]); let all = 0;
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] < 128) continue; const r = p[i], g = p[i + 1], b = p[i + 2], hi = Math.max(r, g, b), d = hi - Math.min(r, g, b), s = hi ? d / hi : 0; all++; if (s < 0.22 || hi < 45) continue;
    const h = (hi === r ? (g - b) / d + 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6 * 4, q = bins[Math.floor(h) % 24], k = s * s * (0.4 + hi / 425); q[0] += k; q[1] += r * k; q[2] += g * k; q[3] += b * k;
  }
  const near = (i, j) => { const d = Math.abs(i - j); return Math.min(d, 24 - d); }, score = i => bins[i][0] + 0.6 * (bins[(i + 1) % 24][0] + bins[(i + 23) % 24][0]), hex = q => '#' + [1, 2, 3].map(i => Math.round(q[i] / q[0]).toString(16).padStart(2, '0')).join('');
  const order = [...bins.keys()].filter(i => bins[i][0] > 0).sort((i, j) => score(j) - score(i)), a = order[0];
  if (a === undefined || score(a) < all * 0.004) return '#3a3f4b#7b8494';
  const b = order.find(i => near(i, a) >= 3 && score(i) > score(a) * 0.08), main = readable(vivid(hex(bins[a])), 4.6);
  return main + readable(b === undefined ? mix(main, 0.3) : vivid(hex(bins[b])), 3);
}
let LOGO = null;
function paint(k) {
  const [, deep, main, acc] = theme(k), set = (n, v) => document.documentElement.style.setProperty(n, v), m = $('meta[name=theme-color]');
  set('--deep', deep); set('--pink', main); set('--pink2', acc); set('--soft', mix(main, 0.86)); set('--cream', mix(main, 0.94)); set('--line', mix(main, 0.8)); set('--edge', mix(main, 0.65)); set('--top1', mix(main, 0.78)); set('--top2', mix(acc, 0.76)); set('--ink', mix(deep, 0.6, 0)); if (m) m.content = main;
}
async function loadBrand() {
  const S = DB.settings; if (!LOGO_OK.test(S.logo || '')) S.logo = ''; paint(S.color); LOGO = null;
  if (S.logo) { const i = new Image(); i.src = S.logo; try { await i.decode(); LOGO = i; } catch (e) { S.logo = ''; } }
}
const logoTag = (cls, src = DB.settings.logo) => src ? `<img class="${cls}" alt="" src="${esc(src)}">` : `<span class="${cls} none" aria-hidden="true">🎂</span>`;
/* the logo in a white circle on the pictures the app makes; gives back how much room the shop name loses */
function drawLogo(x, cx, cy, r) {
  if (!LOGO) return 0; x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = '#fff'; x.fill(); x.clip();
  const s = Math.min(2 * r / LOGO.width, 2 * r / LOGO.height); x.drawImage(LOGO, cx - LOGO.width * s / 2, cy - LOGO.height * s / 2, LOGO.width * s, LOGO.height * s); x.restore(); return 1;
}
async function readLogo(file) {
  const b = await createImageBitmap(file), s = Math.min(1, 320 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(b.width * s)); c.height = Math.max(1, Math.round(b.height * s));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); return { src: c.toDataURL('image/webp', 0.88), color: logoColours(c) };
}
const lookNow = () => `<div class="look" id="look">${logoTag('biglogo', ui.newLogo)}<b>${esc(($('[name=shop]') || {}).value || DB.settings.shop || 'Your bakery')}</b></div>`;
const swatch = (k, on) => { const t = theme(k); return `<label class="sw${OWN.test(k) ? ' own' : ''}"><input type="radio" name="color" value="${k}"${on ? ' checked' : ''}><span class="${OWN.test(k) ? 'dot-own' : 'dot-' + k}"></span>${t[0]}</label>`; };
/* the "Match my logo" choice appears with the logo, already picked */
function ownSwatch(on) { const s = $('.swatches'), old = $('.sw.own'), was = old && $('input', old).checked; if (old) old.remove(); if (ui.newColour) { s.insertAdjacentHTML('afterbegin', swatch(ui.newColour, on)); dotOwn(); } else if (was) $('input', s).checked = true; const c = $('input:checked', s); if (c) paint(c.value); }
const dotOwn = () => { const d = $('.dot-own'); if (d) d.style.background = ui.newColour.slice(0, 7); };
const relook = () => { const l = $('#look'); if (l) l.outerHTML = lookNow(); const o = $('#logoOff'); if (o) o.classList.toggle('hide', !ui.newLogo); };
function pageSetup() {
  const S = DB.settings, first = !S.shop; if (ui.setup !== 1) { ui.setup = 1; ui.newLogo = S.logo; ui.newColour = LOGO ? logoColours(LOGO) : ''; }
  return { t: first ? 'Welcome to Bakers App' : 'Name, logo and colour', back: first ? '' : 'settings', bare: first, html: `${first ? '<p class="mut">Make the app yours. You can change all of this later.</p>' : ''}
  <form class="card" data-form="setup">${lookNow()}
    <label for="suShop">Bakery name</label><input id="suShop" name="shop" value="${esc(S.shop)}" maxlength="60" required placeholder="Example: Sweet Crumbs">
    <label>Logo (the app takes its colours from it)</label><input type="file" id="logoIn" class="hide" accept="image/*"><div class="btns one"><button class="btn sec" type="button" data-act="logopick">Choose logo</button><button class="btn sec${ui.newLogo ? '' : ' hide'}" id="logoOff" type="button" data-act="logooff">Remove logo</button></div>
    <label>Colour</label><div class="swatches" role="radiogroup" aria-label="Colour">${ui.newColour ? swatch(ui.newColour, OWN.test(S.color)) : ''}${Object.keys(THEMES).map(k => swatch(k, colourOk(S.color) === k)).join('')}</div>
    ${first ? `<div class="grid2"><div><label>Your name</label><input name="owner" value="${esc(S.owner)}" maxlength="60"></div><div><label>Phone</label><input name="phone" value="${esc(S.phone)}" maxlength="15" inputmode="tel"></div></div><label>UPI ID (optional, shown on invoices)</label><input name="upi" value="${esc(S.upi)}" maxlength="60"><label class="chk"><input type="checkbox" name="demo"> Add sample orders so I can look around</label>` : ''}
    <div class="btns one"><button class="btn" type="submit">${first ? 'Start using the app' : 'Save'}</button></div></form>
  ${first ? '<div class="card"><h3>Used Bakers App before?</h3><p class="note">Bring back your orders from a backup file.</p><div class="btns one">' + (driveReady() ? '<button class="btn sec" data-act="driveget">☁️ Restore from Google Drive</button>' : '') + '<button class="btn sec" data-act="import">Restore backup file</button></div><input type="file" id="impFile" class="hide" accept=".json,application/json"></div><div class="note">Your orders and customers stay on this phone' + (driveReady() ? ', and in your own Google Drive if you choose to connect it' : '') + '. We cannot see them. <a href="privacy.html">Privacy policy</a></div>' : ''}` };
}
function save() { numberOrders(); try { localStorage.setItem(KEY, JSON.stringify(DB)); driveChanged(); return true; } catch (e) { toast('NOT saved: storage is full. Export a backup and remove photos from old cake notes.', 1); } }

function seed(d) {
  d.settings.demo = true;
  const people = [['Priya Sharma', '9876501234'], ['Rohit Mehta', '9812345670'], ['Anita Das', '9890011223'], ['Suresh Nair', '9845098450'], ['Kavya Reddy', '9900112233'], ['Imran Khan', '9822334455']];
  d.customers = people.map((p, i) => ({ id: 'dc' + i, name: p[0], phone: p[1], address: '', d: 1 }));
  const cakes = [['Chocolate Truffle', 550], ['Black Forest', 500], ['Red Velvet', 650], ['Butterscotch', 480], ['Pineapple', 450], ['Fresh Fruit', 600], ['Rasmalai', 700], ['Photo Cake', 900]];
  let r = 7; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  const now = new Date();
  for (let m = 2; m >= 0; m--) {
    const cnt = m === 0 ? 9 : 12;
    for (let i = 0; i < cnt; i++) {
      const maxDay = m === 0 ? Math.max(1, now.getDate() - 1) : 27;
      const dt = new Date(now.getFullYear(), now.getMonth() - m, 1 + Math.floor(rnd() * maxDay));
      const c = cakes[Math.floor(rnd() * rnd() * cakes.length)];
      const w = [0.5, 1, 1, 1.5, 2, 3][Math.floor(rnd() * 6)];
      const price = Math.round(c[1] * w);
      const date = isoD(dt), del = isoD(new Date(dt.getTime() + 3 * 864e5)), past = del < today();
      const o = { id: 'do' + m + '_' + i, custId: 'dc' + Math.floor(rnd() * 6), cake: c[0], details: '', weight: w, price, date, delivery: del, time: '17:00', address: '', msg: '', status: past ? 'delivered' : 'confirmed', notes: '', pay: [], d: 1 };
      o.pay.push({ id: 'dp' + m + '_' + i, date, amt: past ? price : Math.round(price / 2), method: rnd() > 0.4 ? 'UPI' : 'Cash' });
      d.orders.push(o);
    }
    const mk = isoD(new Date(now.getFullYear(), now.getMonth() - m, 1)).slice(0, 7);
    [['Ingredients', 3200], ['Ingredients', 1800], ['Packaging', 900], ['Gas / Electricity', 650], ['Delivery', 480]].forEach((e, i) =>
      d.expenses.push({ id: 'de' + m + '_' + i, date: mk + '-' + pad(3 + i * 5 > 27 ? 27 : 3 + i * 5), cat: e[0], amt: Math.round(e[1] * (0.85 + rnd() * 0.3)), note: '', method: 'UPI', d: 1 }));
  }
  d.expenses = d.expenses.filter(e => e.date <= today());
  d.notes.push({ id: 'dn1', title: 'Birthday cake for Anaya (demo)', custId: 'dc0', orderId: '', date: today(), f: { flavour: 'Chocolate', size: '1 kg', theme: 'Unicorn', colours: 'Pink, white', msg: 'Happy 5th Anaya', allergy: 'Eggless', topper: 'Gold sprinkles', budget: '₹1200' }, text: 'Customer wants a unicorn horn in fondant. Pickup at 5 PM.', photo: '', d: 1 });
  d.trends.push({ id: 'dt1', platform: 'Instagram', topic: 'Bento cakes with lunchbox style', note: 'Seen on many reels this week', score: 5, date: today(), d: 1 }, { id: 'dt2', platform: 'YouTube', topic: 'Cartoon theme cakes for kids', note: 'Good tutorials', score: 4, date: today(), d: 1 });
}

/* ---------- maths ---------- */
const paid = o => sum(o.pay, p => p.amt);
const isPickup = a => /yashone\s*infinit(?:ee|y)/i.test(a || '');
const tot = o => num(o.price) + num(o.cc) + (isPickup(o.address) ? 0 : num(o.dc));
const bal = o => tot(o) - paid(o);
const live = o => o.status !== 'cancelled';
/* quick look-ups, so long lists stay fast with thousands of orders */
let custIx = { list: null, n: 0, map: null };
const custMap = () => { if (custIx.list !== DB.customers || custIx.n !== DB.customers.length) custIx = { list: DB.customers, n: DB.customers.length, map: new Map(DB.customers.map(c => [c.id, c])) }; return custIx.map; };
const ordersByCust = () => { const m = new Map(); DB.orders.forEach(o => { const l = m.get(o.custId); if (l) l.push(o); else m.set(o.custId, [o]); }); return m; };
const cust = id => custMap().get(id) || { id: '', name: 'Unknown', phone: '', address: '' };
function stats(mk) {
  const inn = sum(DB.orders.flatMap(o => o.pay).filter(p => mkey(p.date) === mk), p => p.amt);
  const out = sum(DB.expenses.filter(e => mkey(e.date) === mk), e => e.amt);
  const ords = DB.orders.filter(o => live(o) && mkey(o.date) === mk);
  const m = {};
  ords.forEach(o => { const c = m[o.cake] || (m[o.cake] = { name: o.cake, n: 0, rev: 0, kg: 0 }); c.n++; c.rev += tot(o); c.kg += o.weight; });
  const cakes = Object.values(m).sort((a, b) => b.n - a.n || b.rev - a.rev);
  const big = ords.slice().sort((a, b) => b.weight - a.weight || tot(b) - tot(a))[0];
  return { inn, out, profit: inn - out, ords, cakes, big, sales: sum(ords, tot) };
}

/* ---------- ui state & helpers ---------- */
const ui = { route: 'home', id: '', month: mkey(today()), ofilter: 'active', mtab: 'all', notePhoto: '', imgFiles: [], imgOut: [], vidUrl: '', vidOut: '', ytRes: null, cal: mkey(today()), day: today(), oback: 'orders' };
/* an important message stays for 6 seconds and is not replaced by a normal one */
function toast(msg, important) { if (!important && Date.now() < (toast.hold || 0)) return; if (important) toast.hold = Date.now() + 6000; const t = $('#toast'); t.textContent = msg; t.classList.remove('hide'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hide'), important ? 6000 : 3200); }
/* While a form is open, the phone's Back button closes the form instead of leaving the page. */
let sheetWatch = null;
function watchBack() {
  if (sheetWatch || !('CloseWatcher' in window)) return;
  try { const w = sheetWatch = new CloseWatcher(); w.onclose = () => { if (sheetWatch !== w) return; sheetWatch = null; const f = orderForm(), at = f ? +f.dataset.at : 1; if (at > 1) { showStep(at - 1); watchBack(); } else closeSheet(); }; } catch (e) { sheetWatch = null; }
}
function openSheet(html) {
  watchBack();
  $('#sheet').innerHTML = `<div class="sheetbox">${html}</div>`; $('#sheet').classList.remove('hide');
}
function closeSheet() { if (sheetWatch) { const w = sheetWatch; sheetWatch = null; w.destroy(); } $('#sheet').classList.add('hide'); $('#sheet').innerHTML = ''; }
function download(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
const bar = (p, cls) => `<svg class="bar ${cls || ''}" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect class="bg" width="100" height="8" rx="4"/><rect class="fg" width="${Math.max(2, Math.min(100, p))}" height="8" rx="4"/></svg>`;
const pill = s => `<span class="pill s-${esc(s)}">${esc(s)}</span>`;
const opts = (arr, sel) => arr.map(a => `<option${a === sel ? ' selected' : ''}>${esc(a)}</option>`).join('');

/* ---------- pages ---------- */
function chart6(mk) {
  const data = [5, 4, 3, 2, 1, 0].map(i => { const m = addM(mk, -i), s = stats(m); return { m, i: s.inn, o: s.out }; });
  const mx = Math.max(1, ...data.flatMap(d => [d.i, d.o]));
  const W = 320, H = 150, base = 125, bh = 100, gw = W / 6;
  let g = '';
  data.forEach((d, k) => {
    const x = k * gw + 8, w = (gw - 16) / 2, hi = d.i / mx * bh, ho = d.o / mx * bh;
    g += `<rect class="bin" x="${x}" y="${base - hi}" width="${w}" height="${hi}" rx="3"/><rect class="bout" x="${x + w + 2}" y="${base - ho}" width="${w}" height="${ho}" rx="3"/><text x="${k * gw + gw / 2}" y="142" class="ax">${esc(mname(d.m).split(' ')[0])}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Money in and money out for the last six months">${g}</svg>`;
}

function pageHome() {
  const mk = ui.month, s = stats(mk);
  const outstanding = sum(DB.orders.filter(live), o => Math.max(0, bal(o)));
  const up = DB.orders.filter(o => !['delivered', 'cancelled'].includes(o.status)).sort((a, b) => a.delivery.localeCompare(b.delivery)).slice(0, 4);
  const star = s.cakes[0], mx = star ? star.n : 1;
  const html = `
  ${DB.settings.demo ? `<div class="banner">You are looking at <b>demo data</b>. <button class="chip" data-act="cleardemo">Clear demo data</button></div>` : ''}
  ${reminderCard()}${driveHome()}${monthlyCard()}${outreachTile()}
  <div class="monthbar"><button class="iconbtn" data-act="mprev" aria-label="Previous month">‹</button><b>${esc(mname(mk))}</b><button class="iconbtn" data-act="mnext" aria-label="Next month">›</button></div>
  <div class="kpis">
    <div class="kpi"><small>Money in</small><b class="in">${inr(s.inn)}</b></div>
    <div class="kpi"><small>Money out</small><b class="out">${inr(s.out)}</b></div>
    <div class="kpi"><small>Profit</small><b class="${s.profit < 0 ? 'out' : 'in'}">${inr(s.profit)}</b></div>
    <div class="kpi"><small>Still to collect</small><b>${inr(outstanding)}</b></div>
  </div>
  ${star ? `<div class="star"><div class="big">👑</div><small>Trending cake · ${esc(mname(mk))}</small><div class="name">${esc(star.name)}</div><div>${star.n} order${star.n > 1 ? 's' : ''} · ${inr(star.rev)} · ${star.kg} kg</div></div>` : `<div class="card empty">No orders in ${esc(mname(mk))} yet.</div>`}
  ${s.big ? `<div class="card" data-go="order/${esc(s.big.id)}"><div class="row"><div><small>🎂 Biggest cake this month</small><b>${esc(s.big.cake)} · ${s.big.weight} kg</b><div><small>${esc(cust(s.big.custId).name)}</small></div></div><b>${inr(s.big.price)}</b></div></div>` : ''}
  ${reviewTile()}
  <div class="card"><div class="row"><h3>Money in vs out (6 months)</h3><button class="chip" data-go="reports">Reports ›</button></div>${chart6(mk)}<div class="legend"><span><i class="dot i"></i>In</span><span><i class="dot o"></i>Out</span></div></div>
  <div class="card"><h3>Cake popularity · ${esc(mname(mk))}</h3>
    ${s.cakes.length ? s.cakes.map((c, i) => `<div class="rank ${i === 0 ? 'top1' : ''}"><div class="row"><span>${i === 0 ? '👑 ' : ''}${esc(c.name)}</span><small>${c.n} orders · ${inr(c.rev)}</small></div>${bar(c.n / mx * 100)}</div>`).join('') : '<div class="empty">Nothing yet.</div>'}
  </div>
  <div class="card"><h3>Coming up</h3>
    ${up.length ? up.map(o => `<div class="item" data-go="order/${esc(o.id)}"><div><b>${esc(cust(o.custId).name)} · ${esc(o.cake)}</b><small>${fdate(o.delivery)} ${esc(ftime(o.time))}</small></div><div class="r">${pill(o.status)}</div></div>`).join('') : '<div class="empty">No pending deliveries.</div>'}
  </div>`;
  return { t: shopName(), html };
}

/* ---------- reports: earning and spending for a period the baker picks, with graphs they choose ---------- */
const SPANS = { 1: 'Monthly', 3: 'Quarterly', 6: '6 months', 12: '12 months' }, REP_TYPES = { bar: 'Columns', line: 'Lines', area: 'Filled lines' };
const REP_SER = { in: ['Earned', 'e'], out: ['Spent', 's'], profit: ['Profit', 'p'] }, REP_CARDS = { money: 'Earned and spent', spend: 'Where the money goes', cakes: 'Best-selling cakes', people: 'Top customers', method: 'How customers paid' };
const repSet = () => { const r = DB.settings.rep || {}, pick = (v, all, d) => { const l = Array.isArray(v) ? v.filter(x => Object.hasOwn(all, x)) : []; return l.length ? l : d; }; return { span: SPANS[r.span] ? +r.span : 6, type: Object.hasOwn(REP_TYPES, r.type) ? r.type : 'bar', ser: pick(r.ser, REP_SER, ['in', 'out']), cards: pick(r.cards, REP_CARDS, Object.keys(REP_CARDS)) }; };
function repData(end, span) {
  const from = addM(end, 1 - span), before = addM(from, -span), rows = [], at = {}, last = new Date(+end.slice(0, 4), +end.slice(5), 0).getDate();
  if (span === 1) for (let d = 1; d <= last; d += 7) { const e = Math.min(last, d + 6); rows.push({ l: d === e ? String(d) : d + '–' + e, in: 0, out: 0 }); } else for (let i = 0; i < span; i++) { const m = addM(from, i); at[m] = i; rows.push({ l: mname(m).split(' ')[0], in: 0, out: 0, m }); }
  const R = { from, end, rows, in: 0, out: 0, n: 0, was: { in: 0, out: 0, n: 0 }, spend: {}, cakes: {}, people: {}, method: {} }, add = (o, k, v) => { o[k] = (Object.hasOwn(o, k) ? o[k] : 0) + v; };
  const put = (d, k, v) => { const m = mkey(d); if (m >= from && m <= end) { R[k] += v; rows[span === 1 ? Math.floor((+String(d).slice(8, 10) - 1) / 7) : at[m]][k] += v; return true; } if (m >= before && m < from) R.was[k] += v; return false; };
  for (const o of DB.orders) {
    for (const p of o.pay) if (put(p.date, 'in', num(p.amt))) { add(R.method, p.method || 'Other', num(p.amt)); add(R.people, o.custId, num(p.amt)); }
    if (live(o)) { const m = mkey(o.date); if (m >= from && m <= end) { R.n++; add(R.cakes, o.cake, tot(o)); } else if (m >= before && m < from) R.was.n++; }
  }
  for (const e of DB.expenses) if (put(e.date, 'out', num(e.amt))) add(R.spend, e.cat || 'Other', num(e.amt));
  rows.forEach(r => { r.profit = r.in - r.out; }); R.profit = R.in - R.out; R.was.profit = R.was.in - R.was.out; return R;
}
const short = n => { const v = Math.abs(n), s = n < 0 ? '-' : ''; return s + (v >= 1e7 ? +(v / 1e7).toFixed(1) + 'Cr' : v >= 1e5 ? +(v / 1e5).toFixed(1) + 'L' : v >= 1e4 ? +(v / 1e3).toFixed(1) + 'K' : v.toLocaleString('en-IN')); };
function repChart(rows, ser, type) {
  const W = 340, H = 214, L = 42, T = 10, B = 186, all = rows.flatMap(r => ser.map(k => r[k])), lo = Math.min(0, ...all), hi = Math.max(lo < 0 ? 0 : 1, ...all), raw = (hi - lo) / 4, p = 10 ** Math.floor(Math.log10(raw)), step = Math.max(1, [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= raw));
  const top = Math.ceil(hi / step) * step, bot = Math.floor(lo / step) * step, y = v => T + (top - v) / (top - bot) * (B - T), gw = (W - L - 4) / rows.length, cx = i => L + gw * (i + 0.5), f = n => +n.toFixed(1); let g = '';
  for (let v = bot; v <= top + step / 2; v += step) g += `<line class="${Math.abs(v) < step / 2 ? 'gz' : 'gl'}" x1="${L}" x2="${W - 4}" y1="${f(y(v))}" y2="${f(y(v))}"/><text class="ay" x="${L - 6}" y="${f(y(v) + 3.5)}">${short(Math.round(v))}</text>`;
  if (type === 'bar') {
    const w = Math.max(2, Math.min(24, (gw * 0.76 - 2 * (ser.length - 1)) / ser.length)), all = w * ser.length + 2 * (ser.length - 1);
    rows.forEach((r, i) => ser.forEach((k, j) => { if (!r[k]) return; const x = f(cx(i) - all / 2 + j * (w + 2)), h = Math.max(1, Math.abs(y(r[k]) - y(0))), q = Math.min(4, w / 2, h), s = r[k] > 0 ? 1 : -1, z = f(y(0)), e = f(z - s * h); g += `<path class="m-${REP_SER[k][1]}" d="M${x} ${z}V${f(e + s * q)}Q${x} ${e} ${f(x + q)} ${e}H${f(x + w - q)}Q${f(x + w)} ${e} ${f(x + w)} ${f(e + s * q)}V${z}Z"/>`; }));
  } else ser.forEach(k => {
    const pts = rows.map((r, i) => f(cx(i)) + ' ' + f(y(r[k])));
    if (type === 'area') g += `<path class="w-${REP_SER[k][1]}" d="M${f(cx(0))} ${f(y(0))}L${pts.join('L')}L${f(cx(rows.length - 1))} ${f(y(0))}Z"/>`;
    g += `<path class="l-${REP_SER[k][1]}" d="M${pts.join('L')}"/>` + rows.map((r, i) => `<circle class="d-${REP_SER[k][1]}" cx="${f(cx(i))}" cy="${f(y(r[k]))}" r="4"/>`).join('');
  });
  rows.forEach((r, i) => { g += `<text class="ax" x="${f(cx(i))}" y="203">${esc(r.l)}</text><rect class="hit" x="${f(L + gw * i)}" y="${T}" width="${f(gw)}" height="${H - T}" data-act="reptap" data-k="${i}" tabindex="0" role="button" aria-label="${esc(r.l + ': ' + ser.map(k => REP_SER[k][0] + ' ' + inr(r[k])).join(', '))}"/>`; });
  return `<svg class="rep" viewBox="0 0 ${W} ${H}" role="group" aria-label="Graph of ${esc(ser.map(k => REP_SER[k][0].toLowerCase()).join(', '))}">${g}</svg>`;
}
function repList(obj, name) {
  const l = Object.entries(obj).filter(x => x[1] > 0).sort((p, q) => q[1] - p[1]), all = sum(l, x => x[1]), show = l.length > 7 ? [...l.slice(0, 6), ['', sum(l.slice(6), x => x[1])]] : l; if (!l.length) return '<div class="empty">Nothing in this period.</div>';
  return show.map(([k, v]) => `<div class="rank"><div class="row"><span>${k ? esc(name ? name(k) : k) : 'All others (' + (l.length - 6) + ')'}</span><small>${inr(v)} · ${Math.round(v / all * 100)}%</small></div>${bar(v / show.reduce((m, x) => Math.max(m, x[1]), 1) * 100, 'one')}</div>`).join('');
}
function pageReports() {
  const S = repSet(), end = ui.repEnd || mkey(today()), R = ui.rep = repData(end, S.span), long = k => MONTH_NAMES[+k.slice(5) - 1].slice(0, 3) + ' ' + k.slice(0, 4), label = S.span === 1 ? monthLabel(end) : long(R.from) + ' to ' + long(end);
  const diff = (k, up) => { const d = R[k] - R.was[k]; if (!R.was.in && !R.was.out && !R.was.n) return '<small>No earlier data</small>'; return d ? `<small class="${(d > 0) === up ? 'in' : 'out'}">${d > 0 ? '▲' : '▼'} ${k === 'n' ? Math.abs(d) : inr(Math.abs(d))} ${d > 0 ? 'more' : 'less'}</small>` : '<small>Same as before</small>'; };
  const kpi = (l, k, up) => `<div class="kpi"><small>${l}</small><b>${k === 'n' ? R.n : inr(R[k])}</b>${diff(k, up)}</div>`, card = { spend: () => repList(R.spend), cakes: () => repList(R.cakes), people: () => repList(R.people, k => cust(k).name), method: () => repList(R.method) };
  card.money = () => `${S.ser.length > 1 ? `<div class="legend">${S.ser.map(k => `<span><i class="dot c-${REP_SER[k][1]}"></i>${REP_SER[k][0]}</span>`).join('')}</div>` : ''}${repChart(R.rows, S.ser, S.type)}<div class="repsay" id="repSay" role="status">Tap the graph to see the amounts.</div>
    <details><summary>See the numbers</summary><table class="nums"><tr><th>${S.span === 1 ? 'Days' : 'Month'}</th><th>Earned</th><th>Spent</th><th>Profit</th></tr>${R.rows.map(r => `<tr><td>${esc(r.m ? long(r.m) : r.l)}</td><td>${inr(r.in)}</td><td>${inr(r.out)}</td><td>${inr(r.profit)}</td></tr>`).join('')}</table></details>`;
  const names = { ...REP_CARDS, money: S.ser.map(k => REP_SER[k][0]).join(', ').replace(/, ([^,]*)$/, ' and $1') };
  return { t: 'Reports', back: 'tools', html: `${DB.settings.demo ? '<div class="banner">These are <b>sample orders</b>.</div>' : ''}<div class="repbar"><select id="repSpan" aria-label="Period">${Object.entries(SPANS).map(([k, l]) => `<option value="${k}"${+k === S.span ? ' selected' : ''}>${l}</option>`).join('')}</select><button class="btn sec" data-act="repedit">Change graphs</button></div>
  <div class="monthbar"><button class="iconbtn" data-act="repprev" aria-label="Earlier">‹</button><b>${esc(label)}</b><button class="iconbtn" data-act="repnext" aria-label="Later"${end >= mkey(today()) ? ' disabled' : ''}>›</button></div>
  <div class="kpis">${kpi('Earned', 'in', true)}${kpi('Spent', 'out', false)}${kpi('Profit', 'profit', true)}${kpi('Orders', 'n', true)}</div><div class="note repnote">Compared with the ${S.span === 1 ? 'month' : S.span + ' months'} before.</div>
  ${S.cards.map(k => `<div class="card"><h3>${esc(names[k])}</h3>${card[k]()}</div>`).join('')}` };
}
function repMove(n) { const S = repSet(), now = mkey(today()), k = addM(ui.repEnd || now, n * S.span); ui.repEnd = k > now ? now : k; render(true); }

function pageOrders() {
  const f = ui.ofilter;
  let list = DB.orders.slice();
  if (f === 'active') list = list.filter(o => !['delivered', 'cancelled'].includes(o.status)).sort((a, b) => a.delivery.localeCompare(b.delivery));
  else if (f === 'all') list.sort((a, b) => b.date.localeCompare(a.date));
  else list = list.filter(o => o.status === f).sort((a, b) => b.date.localeCompare(a.date));
  const chip = (k, l) => `<button class="chip ${f === k ? 'on' : ''}" data-act="ofilter" data-k="${k}">${l}</button>`;
  const html = `<div class="btns"><button class="btn sec" data-go="import">💬 From WhatsApp</button><button class="btn sec" data-act="neworder">📞 Call / walk-in</button></div><div class="chips">${chip('active', 'Active')}${chip('delivered', 'Delivered')}${chip('cancelled', 'Cancelled')}${chip('all', 'All')}</div>
  <div class="card">${list.length ? list.slice(0, ui.olimit || 100).map(o => `<div class="item" data-go="order/${esc(o.id)}"><div><b>${esc(cust(o.custId).name)}</b><small>${esc(o.cake)} · ${o.weight} kg · ${fdate(o.delivery)}</small>${o.no ? `<div><small>${esc(o.no)}</small></div>` : ''}</div><div class="r">${pill(o.status)}<small>${bal(o) > 0 && live(o) ? 'Due ' + inr(bal(o)) : inr(tot(o))}</small>${corner(o)}</div></div>`).join('') : '<div class="empty">No orders here.</div>'}</div>${list.length > (ui.olimit || 100) ? `<div class="btns one"><button class="btn sec" data-act="omore">Show more (${list.length - (ui.olimit || 100)} left)</button></div>` : ''}`;
  return { t: 'Orders', html, fab: 'neworder' };
}

function pageOrder(id) {
  const o = DB.orders.find(x => x.id === id);
  if (!o) return { t: 'Order', back: 'orders', html: '<div class="empty">Order not found.</div>' };
  const c = cust(o.custId), inv = DB.invoices.find(i => i.orderId === o.id), notes = DB.notes.filter(n => n.orderId === o.id);
  const msg = `Hi ${c.name}, this is ${DB.settings.shop} about your ${o.cake} (${o.weight} kg) for ${fdate(o.delivery)}.`;
  const html = `
  <div class="card"><div class="row"><h3>${esc(o.cake)} · ${o.weight} kg</h3><div class="r">${pill(o.status)}${o.review || o.status === 'delivered' ? `<button class="ratebtn" data-act="editreview" data-id="${esc(o.id)}" aria-label="${o.review ? 'Change the ratings' : o.own ? 'My rating ' + o.own + ' stars. Add the customer’s ratings' : 'Rate this order'}">${corner(o) || '☆ Rate'}</button>` : ''}</div></div>
    <dl class="kv">${o.no ? `<dt>Order no.</dt><dd><b>${esc(o.no)}</b></dd>` : ''}<dt>Customer</dt><dd>${esc(c.name)}</dd><dt>Phone</dt><dd>${esc(c.phone)}</dd><dt>Delivery</dt><dd>${fdate(o.delivery)} ${esc(ftime(o.time))}</dd>
    ${o.address ? `<dt>Address</dt><dd>${esc(o.address)}</dd>` : ''}${o.details ? `<dt>Details</dt><dd>${esc(o.details)}</dd>` : ''}${o.msg ? `<dt>Cake message</dt><dd>${esc(o.msg)}</dd>` : ''}${o.notes ? `<dt>Notes</dt><dd>${esc(o.notes)}</dd>` : ''}<dt>Booked</dt><dd>${fdate(o.date)}${o.src ? ' · ' + esc(o.src) : ''}</dd></dl>
    <div class="btns">${c.phone ? `<a class="btn sec" href="tel:${esc(c.phone)}">📞 Call</a><a class="btn sec" target="_blank" rel="noopener noreferrer" href="https://wa.me/${esc(waNum(c.phone))}?text=${encodeURIComponent(msg)}">💬 WhatsApp</a>` : ''}</div>
    <div class="note">WhatsApp opens on your tap; nothing is sent automatically.</div></div>
  <div class="card"><h3>Status</h3><div class="chips">${STATUS.map(s => `<button class="chip ${o.status === s ? 'on' : ''}" data-act="setstatus" data-id="${esc(o.id)}" data-k="${s}">${s}</button>`).join('')}</div>
    ${['delivered', 'cancelled'].includes(o.status) ? '' : `<div class="btns one"><button class="btn sec" data-act="calone" data-id="${esc(o.id)}">📅 Remind me in my calendar</button></div><div class="note">Alarms: 1 day before and 2 hours before. Only the customer name, cake and time go into the event. Your calendar app may sync it to your Google account.</div>`}</div>
  <div class="card"><div class="row"><h3>Payments</h3><b>${inr(tot(o))}</b></div>
    ${o.pay.map(p => `<div class="item" data-act="delpay" data-id="${esc(o.id)}" data-k="${esc(p.id)}"><div><b class="in">+ ${inr(p.amt)}</b><small>${fdate(p.date)} · ${esc(p.method)}</small></div><small>tap to remove</small></div>`).join('') || '<div class="empty">No payment yet.</div>'}
    <div class="row"><span>Received ${inr(paid(o))}</span><b class="${bal(o) > 0 ? 'out' : 'in'}">${bal(o) > 0 ? 'Balance ' + inr(bal(o)) : 'Fully paid ✓'}</b></div>
    <div class="btns one"><button class="btn" data-act="addpay" data-id="${esc(o.id)}">+ Add payment received</button></div></div>
  <div class="card"><h3>📸 Customer's photos &amp; instructions</h3>
    ${(o.refs || []).map(r => `<div class="refitem"><img class="photo" data-pid="${esc(r.id)}" alt="Customer reference photo"><div>${r.ins ? esc(r.ins) : '<small>No instructions written</small>'}</div><button class="btn red sm" data-act="delphoto" data-id="${esc(o.id + '|r|' + r.id)}">Remove photo</button></div>`).join('') || '<div class="empty">Add the photo the customer sent and what they want.</div>'}
    <div class="btns one"><button class="btn sec" data-act="addref" data-id="${esc(o.id)}">+ Add customer photo</button></div></div>
  <div class="card"><h3>🎂 Finished cake photos</h3>
    ${(o.after || []).map(p => `<div class="refitem"><img class="photo" data-pid="${esc(p)}" alt="Finished cake photo"><button class="btn red sm" data-act="delphoto" data-id="${esc(o.id + '|a|' + p)}">Remove photo</button></div>`).join('') || '<div class="empty">After the cake is ready, add its photo here.</div>'}
    <input type="file" id="afterIn" class="hide" accept="image/*" multiple>
    <div class="btns one"><button class="btn sec" data-act="addafter">+ Add finished cake photo</button></div>
    ${(o.refs || []).length && (o.after || []).length ? `<h3>✨ Before &amp; after slide</h3><div id="slideBox" class="note">Making your slide…</div><div class="note">Ask the customer before you post their photo.</div>` : ''}</div>
  <div class="card"><h3>⭐ Customer review &amp; feedback</h3>
    ${o.review ? `<div class="stars" role="img" aria-label="${o.review.stars} out of 5 stars">${stars(o.review.stars)}</div>${catsOf(o.review).length ? `<dl class="kv">${catsOf(o.review).map(c => `<dt>${c[1]}</dt><dd class="stars sm" role="img" aria-label="${o.review[c[0]]} out of 5">${stars(o.review[c[0]])}</dd>`).join('')}</dl>` : ''}<p>${o.review.text ? esc(o.review.text) : '<small>No comment written</small>'}</p>${o.review.imp ? `<dl class="kv"><dt>Note to self</dt><dd>${esc(o.review.imp)}</dd></dl>` : ''}<small>${fdate(o.review.date)} · ${o.review.pub ? 'OK to post publicly' : 'Private, not for posting'}</small>
      <div class="btns"><button class="btn sec" data-act="editreview" data-id="${esc(o.id)}">Edit review</button><button class="btn" data-act="reviewcard" data-id="${esc(o.id)}"${o.review.pub ? '' : ' disabled'}>🖼️ Review card</button></div>`
    : `<div class="empty">No feedback yet.</div><div class="btns">${c.phone ? `<a class="btn sec" target="_blank" rel="noopener noreferrer" href="${askUrl(o)}">💬 Ask for review</a>` : ''}<button class="btn" data-act="editreview" data-id="${esc(o.id)}">+ Add review</button></div>`}</div>
  <div class="card"><h3>Documents</h3><div class="btns">
    ${inv ? `<button class="btn" data-go="invoice/${esc(inv.id)}">🧾 View invoice</button>` : `<button class="btn" data-act="mkinv" data-id="${esc(o.id)}">🧾 Create invoice</button>`}
    <button class="btn sec" data-go="note/new?order=${esc(o.id)}">📝 Customization note</button></div>
    ${notes.map(n => `<div class="item" data-go="note/${esc(n.id)}"><b>${esc(n.title)}</b><small>${fdate(n.date)}</small></div>`).join('')}</div>
  <div class="btns"><button class="btn sec" data-act="editorder" data-id="${esc(o.id)}">Edit order</button><button class="btn red" data-act="delorder" data-id="${esc(o.id)}">Delete</button></div>`;
  return { t: 'Order', back: ui.oback, html };
}

function pageMoney() {
  const mk = ui.month, s = stats(mk), t = ui.mtab;
  const ins = DB.orders.flatMap(o => o.pay.map(p => ({ k: 'in', date: p.date, amt: p.amt, label: cust(o.custId).name, sub: o.cake + ' · ' + p.method, go: 'order/' + o.id }))).filter(x => mkey(x.date) === mk);
  const outs = DB.expenses.filter(e => mkey(e.date) === mk).map(e => ({ k: 'out', date: e.date, amt: e.amt, label: e.cat, sub: e.note || e.method, id: e.id }));
  const rows = [...(t !== 'out' ? ins : []), ...(t !== 'in' ? outs : [])].sort((a, b) => b.date.localeCompare(a.date));
  const chip = (k, l) => `<button class="chip ${t === k ? 'on' : ''}" data-act="mtab" data-k="${k}">${l}</button>`;
  const html = `<div class="monthbar"><button class="iconbtn" data-act="mprev" aria-label="Previous month">‹</button><b>${esc(mname(mk))}</b><button class="iconbtn" data-act="mnext" aria-label="Next month">›</button></div>
  <div class="kpis"><div class="kpi"><small>Money in</small><b class="in">${inr(s.inn)}</b></div><div class="kpi"><small>Money out</small><b class="out">${inr(s.out)}</b></div></div>
  <div class="chips">${chip('all', 'All')}${chip('in', 'Money in')}${chip('out', 'Money out')}</div>
  <div class="card">${rows.length ? rows.map(r => `<div class="item" ${r.go ? `data-go="${esc(r.go)}"` : `data-act="editexp" data-id="${esc(r.id)}"`}><div><b>${esc(r.label)}</b><small>${fdate(r.date)} · ${esc(r.sub)}</small></div><b class="${r.k}">${r.k === 'in' ? '+' : '−'} ${inr(r.amt)}</b></div>`).join('') : '<div class="empty">No entries this month.</div>'}</div>
  <div class="note">Money in comes from payments on orders. Add costs with the + button.</div>`;
  return { t: 'Money', html, fab: 'newexp' };
}

/* ---------- calendar and daily cake limit ---------- */
/* One order counts as one cake. A limit for one date (0 = day off) wins over the usual limit. null = no limit. */
const usualMax = () => Math.max(0, Math.round(num(DB.settings.dayMax)));
const ownMax = d => { const x = DB.settings.days, v = x && Object.hasOwn(x, d) ? x[d] : null; return Number.isInteger(v) && v >= 0 ? v : null; };
const maxOn = d => ownMax(d) ?? (usualMax() || null);
const cakes = n => n + ' cake' + (n === 1 ? '' : 's');
/* cakes per delivery date, without cancelled orders and without the order being edited */
function dayCounts(skip) { const m = new Map(); DB.orders.forEach(o => { if (live(o) && o.id !== skip) m.set(o.delivery, (m.get(o.delivery) || 0) + 1); }); return m; }
const noRoom = (d, m) => { const x = maxOn(d); return x !== null && (m.get(d) || 0) >= x; };
function nextFree(d, m) { for (let i = 1; i <= 366; i++) { const x = addDays(d, i); if (!noRoom(x, m)) return x; } return ''; }
function pageCalendar() {
  const mk = ui.cal, [y, m] = mk.split('-').map(Number), now = today(), n = dayCounts(), usual = usualMax(), day = ui.day;
  const cells = Array(new Date(y, m - 1, 1).getDay()).fill('<span></span>');
  for (let i = 1, last = new Date(y, m, 0).getDate(); i <= last; i++) {
    const d = mk + '-' + pad(i), c = n.get(d) || 0, x = maxOn(d), off = x === 0, full = x !== null && c >= x;
    const cls = [d < now ? 'past' : off ? 'off' : full ? 'full' : c ? 'some' : '', d === now ? 'now' : '', d === day ? 'on' : ''].join(' ');
    const say = off ? 'day off' + (c ? ', ' + cakes(c) : '') : x === null ? cakes(c) : c + ' of ' + cakes(x) + (full ? ', full' : '');
    cells.push(`<button class="${cls}" data-act="calday" data-k="${d}" aria-label="${esc(longDate(d) + ', ' + say)}" aria-pressed="${d === day}"><b>${i}</b><small>${off ? 'Off' + (c ? ' ' + c : '') : c ? (x === null ? c : c + '/' + x) : ''}</small></button>`);
  }
  const list = DB.orders.filter(o => live(o) && o.delivery === day).sort((a, b) => (a.time || '').localeCompare(b.time || '')), x = maxOn(day), left = x === null ? 0 : x - list.length;
  const state = x === 0 ? 'Day off' + (list.length ? ', but ' + cakes(list.length) + ' booked' : '') : x === null ? cakes(list.length) : `${list.length} of ${cakes(x)} · ${left > 0 ? left + ' more can fit' : left === 0 ? 'Full' : -left + ' over your limit'}`;
  return { t: 'Calendar', html: `
  <div class="card"><div class="row"><div><small>Daily limit</small><b>${usual ? cakes(usual) + ' a day' : 'Not set'}</b></div><button class="btn sec sm" data-act="calmax">${usual ? 'Change' : 'Set limit'}</button></div>${usual ? '' : '<div class="note">Set how many cakes you can make in a day. The app then warns you before you take too many.</div>'}</div>
  <div class="monthbar"><button class="iconbtn" data-act="calprev" aria-label="Previous month">‹</button><b>${esc(mname(mk))}</b><button class="iconbtn" data-act="calnext" aria-label="Next month">›</button></div>
  <div class="card"><div class="cal calhead" aria-hidden="true">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(w => `<small>${w}</small>`).join('')}</div><div class="cal">${cells.join('')}</div>
    <div class="legend"><span><i class="dot some"></i>Booked</span><span><i class="dot full"></i>Full</span><span><i class="dot off"></i>Day off</span></div>${mk !== mkey(now) || day !== now ? '<div class="btns one"><button class="btn sec" data-act="caltoday">Go to today</button></div>' : ''}</div>
  <div class="card" id="calDay"><h3>${esc(longDate(day))}</h3><div class="${x !== null && left <= 0 ? 'warn' : 'mut'}">${state}</div>
    ${list.map(o => `<div class="item" data-go="order/${esc(o.id)}"><div><b>${esc(cust(o.custId).name)} · ${esc(o.cake)}</b><small>${[ftime(o.time), o.weight + ' kg'].filter(Boolean).map(esc).join(' · ')}</small></div><div class="r">${pill(o.status)}</div></div>`).join('')}
    ${day < now ? '' : '<div class="btns"><button class="btn" data-act="caladd">+ Add order</button><button class="btn sec" data-act="calone1">Limit for this day</button></div>'}</div>` };
}
/* under the delivery date in the order form: how busy that day is, and the next day with room */
function dayNote() {
  const f = orderForm(), b = $('#dayNote'); if (!f || !b) return false;
  const d = f.elements.delivery.value, o = DB.orders.find(x => x.id === f.dataset.id), m = dayCounts(f.dataset.id), c = m.get(d) || 0, x = d ? maxOn(d) : null;
  const clash = !!d && d >= today() && !(o && (o.delivery === d || !live(o))) && noRoom(d, m), free = clash ? nextFree(d, m) : '';
  b.classList.toggle('hide', !d || (x === null && !c)); b.classList.toggle('full', clash);
  b.innerHTML = `<span>${x === 0 ? '<b>Day off</b>' : (clash ? '<b>Day full.</b> ' : '') + (x === null ? cakes(c) + ' already that day' : c + ' of ' + cakes(x) + ' booked')}</span>${free ? `<button type="button" class="chip" data-act="usefree" data-k="${free}">Use ${esc(fdate(free))}</button>` : ''}`;
  if (f.dataset.okday !== d) delete f.dataset.okday; /* another date was picked: ask again */
  f.querySelector('[type=submit]').textContent = clash && f.dataset.okday === d ? 'Save anyway' : 'Save';
  return clash;
}

function pageTools() {
  const tile = (go, ic, l) => `<div class="tile" data-go="${go}"><span>${ic}</span>${l}</div>`;
  return { t: 'Tools', html: `<div class="tiles">${tile('reports', '📊', 'Reports')}${tile('customers', '👥', 'Customers')}${tile('invoices', '🧾', 'Invoices')}${tile('notes', '📝', 'Cake notes')}${tile('reviews', '⭐', 'Reviews')}${tile('outreach', '📣', 'Flyer &amp; outreach')}${tile('trends', '📈', 'Trends')}${tile('photos', '🖼️', 'Photo editor')}${tile('video', '🎬', 'Video editor')}${tile('myvideos', '📺', 'Instagram &amp; YouTube')}${tile('bulk', '📥', 'Past orders')}${tile('settings', '🔒', 'Settings & security')}${tile('help', '❓', 'Help videos')}</div>` };
}

function pageCustomers() {
  const by = ordersByCust(), rows = DB.customers.map(c => { const os = (by.get(c.id) || []).filter(live); return { c, n: os.length, spent: sum(os, paid), due: sum(os, o => Math.max(0, bal(o))) }; }).sort((a, b) => b.spent - a.spent);
  return { t: 'Customers', back: 'tools', html: `<div class="card">${rows.map(r => `<div class="item" data-go="customer/${esc(r.c.id)}"><div><b>${esc(r.c.name)}</b><small>${esc(r.c.phone)} · ${r.n} orders</small></div><div class="r"><b>${inr(r.spent)}</b>${r.due ? `<small class="out">Due ${inr(r.due)}</small>` : ''}</div></div>`).join('') || '<div class="empty">No customers yet. They are added when you create an order.</div>'}</div>` };
}
function pageCustomer(id) {
  const c = DB.customers.find(x => x.id === id); if (!c) return { t: 'Customer', back: 'customers', html: '<div class="empty">Not found.</div>' };
  const os = DB.orders.filter(o => o.custId === id).sort((a, b) => b.date.localeCompare(a.date));
  return { t: c.name, back: 'customers', html: `<div class="card"><dl class="kv"><dt>Phone</dt><dd>${esc(c.phone)}</dd><dt>Orders</dt><dd>${os.length}</dd><dt>Paid so far</dt><dd>${inr(sum(os.filter(live), paid))}</dd></dl></div><div class="card"><h3>Orders</h3>${os.map(o => `<div class="item" data-go="order/${esc(o.id)}"><div><b>${esc(o.cake)} · ${o.weight} kg</b><small>${fdate(o.date)}${o.no ? ' · ' + esc(o.no) : ''}</small></div>${pill(o.status)}</div>`).join('')}</div>` };
}

function invTotals(inv) {
  const sub = sum(inv.lines, l => l.q * l.r), after = Math.max(0, sub - inv.discount), tax = Math.round(after * inv.taxPct / 100);
  return { sub, after, tax, total: after + tax };
}
function pageInvoices() {
  const rows = DB.invoices.slice().sort((a, b) => b.no.localeCompare(a.no));
  return { t: 'Invoices', back: 'tools', html: `<div class="card">${rows.map(i => `<div class="item" data-go="invoice/${esc(i.id)}"><div><b>${esc(i.no)}</b><small>${esc(i.cust.name)} · ${fdate(i.date)}</small></div><b>${inr(invTotals(i).total)}</b></div>`).join('') || '<div class="empty">No invoices yet. Open an order and tap “Create invoice”.</div>'}</div>` };
}
const fdatey = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const ON_PHONE = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
/* The invoice PDF is made on this phone. The page is drawn as a picture, so ₹, Hindi and Marathi names always look right. */
function drawInvoice(x, i, W) {
  const o = DB.orders.find(z => z.id === i.orderId), t = invTotals(i), p = o ? paid(o) : 0, S = DB.settings, L = 110, R = W - 110, due = t.total - p, C = theme(S.color), sx = LOGO ? L + 190 : L, sw = LOGO ? 730 : 920; let y = 0;
  const put = (s, px, py, size, o = {}) => { x.font = (o.b ? 'bold ' : '') + size + 'px sans-serif'; x.fillStyle = o.c || '#2b1540'; x.textAlign = o.r ? 'right' : 'left'; x.fillText(s, px, py, o.w || R - L); };
  const block = (s, px, size, w, o = {}) => { x.font = (o.b ? 'bold ' : '') + size + 'px sans-serif'; for (const l of wrapLines(x, String(s).trim(), w)) { y += size * 1.4; put(l, px, y, size, { ...o, w }); } };
  const rule = c => { x.fillStyle = c || mix(C[2], 0.8); x.fillRect(L, y, R - L, 2); };
  x.fillStyle = C[2]; x.fillRect(0, 0, W, 28); drawLogo(x, L + 80, 160, 80);
  y = 130; put('INVOICE', R, y, 60, { b: 1, r: 1, c: C[2], w: 420 }); put(i.no, R, y + 56, 34, { b: 1, r: 1, w: 420 }); put('Date: ' + fdatey(i.date), R, y + 104, 30, { r: 1, w: 420 }); if (o && o.no) put('Order: ' + o.no, R, y + 150, 30, { r: 1, w: 420 });
  y = 60; block(shopName(), sx, 60, sw, { b: 1 }); y += 12;
  for (const s of [S.owner, S.phone, S.address, S.fssai && 'FSSAI: ' + S.fssai]) if (s) block(s, sx, 30, sw, { c: '#5f5170' });
  y = Math.max(y, 290) + 50; rule(); y += 26;
  block('BILL TO', L, 26, 900, { c: '#5f5170', b: 1 }); block(i.cust.name || 'Customer', L, 40, R - L, { b: 1 }); if (i.cust.phone) block(i.cust.phone, L, 32, R - L);
  y += 60; x.fillStyle = mix(C[2], 0.9); x.fillRect(L, y, R - L, 74); y += 49;
  put('Item', L + 24, y, 30, { b: 1 }); put('Qty', R - 330, y, 30, { b: 1, r: 1 }); put('Amount', R - 24, y, 30, { b: 1, r: 1 }); y += 25;
  for (const l of i.lines) { const top = y + 14; y = top; block(l.d, L + 24, 32, R - L - 480); put(String(l.q), R - 330, top + 45, 32, { r: 1 }); put(inr(l.q * l.r), R - 24, top + 45, 32, { r: 1, w: 280 }); y += 26; rule(); }
  y += 20;
  const row = (k, v, big) => { y += big ? 66 : 54; put(k, R - 620, y, big ? 38 : 32, { b: big, w: 320 }); put(v, R - 24, y, big ? 38 : 32, { b: big, r: 1, w: 280 }); };
  row('Subtotal', inr(t.sub)); if (i.discount) row('Discount', '− ' + inr(i.discount)); if (i.taxPct) row('Tax ' + i.taxPct + '%', inr(t.tax));
  y += 24; x.fillStyle = mix(C[2], 0.8); x.fillRect(R - 620, y, 620, 2); row('Total', inr(t.total), true); row('Paid', inr(p));
  y += 28; x.fillStyle = due > 0 ? '#fdeaf4' : '#e6f5ec'; x.fillRect(R - 644, y, 644, 92); y -= 6; row(due > 0 ? 'Balance due' : due < 0 ? 'Paid extra' : 'Fully paid', inr(Math.abs(due)), true);
  y += 90; if (S.upi && due > 0) block('Pay by UPI: ' + S.upi, L, 36, R - L, { b: 1 });
  y += 30; block('Thank you for ordering with ' + shopName() + '!', L, 32, R - L, { c: '#5f5170' });
  return y + 90;
}
async function invoicePdf(i) {
  const W = 1654, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = 10;
  const H = Math.min(8000, Math.max(2339, Math.ceil(drawInvoice(x, i, W)))); c.height = H; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); drawInvoice(x, i, W);
  const jpg = await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('no picture')), 'image/jpeg', 0.92)), pw = 595.28, ph = (pw * H / W).toFixed(2);
  const parts = [], at = []; let n = 0; const add = s => { const b = typeof s === 'string' ? new TextEncoder().encode(s) : s; parts.push(b); n += b.size || b.length; }, obj = (k, s) => { at[k] = n; add(k + ' 0 obj\n' + s); };
  const draw = `q ${pw} 0 0 ${ph} 0 0 cm /I Do Q`, title = [...('Invoice ' + i.no)].map(z => z.charCodeAt(0).toString(16).padStart(4, '0')).join('');
  add('%PDF-1.4\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, '<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</DisplayDocTitle true>>>>\nendobj\n'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n');
  obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pw} ${ph}]/Resources<</XObject<</I 5 0 R>>>>/Contents 4 0 R>>\nendobj\n`);
  obj(4, `<</Length ${draw.length}>>\nstream\n${draw}\nendstream\nendobj\n`);
  obj(5, `<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.size}>>\nstream\n`); add(jpg); add('\nendstream\nendobj\n');
  obj(6, `<</Title<FEFF${title}>>>\nendobj\n`);
  const start = n; add('xref\n0 7\n0000000000 65535 f \n' + at.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size 7/Root 1 0 R/Info 6 0 R>>\nstartxref\n${start}\n%%EOF\n`);
  return new File(parts, i.no.replace(/^INV-/, 'Invoice-').replace(/[^\w-]/g, '') + '.pdf', { type: 'application/pdf' });
}
function pageInvoice(id) {
  const i = DB.invoices.find(x => x.id === id); if (!i) return { t: 'Invoice', back: 'invoices', html: '<div class="empty">Not found.</div>' };
  const o = DB.orders.find(x => x.id === i.orderId), t = invTotals(i), p = o ? paid(o) : 0, S = DB.settings;
  const html = `<div class="invoice"><div class="row"><div>${S.logo ? logoTag('invlogo') : ''}<h2>${esc(S.shop)}</h2><small>${esc(S.owner)} ${esc(S.phone)}<br>${esc(S.address)}${S.fssai ? '<br>FSSAI: ' + esc(S.fssai) : ''}</small></div><div class="r"><b>INVOICE</b><br>${esc(i.no)}<br><small>${fdatey(i.date)}${o && o.no ? '<br>Order ' + esc(o.no) : ''}</small></div></div>
    <p><small>Bill to</small><br><b>${esc(i.cust.name)}</b> ${esc(i.cust.phone)}</p>
    <table><tr><th>Item</th><th class="num">Qty</th><th class="num">Amount</th></tr>${i.lines.map(l => `<tr><td>${esc(l.d)}</td><td class="num">${l.q}</td><td class="num">${inr(l.q * l.r)}</td></tr>`).join('')}
    <tr><td colspan="2">Subtotal</td><td class="num">${inr(t.sub)}</td></tr>${i.discount ? `<tr><td colspan="2">Discount</td><td class="num">− ${inr(i.discount)}</td></tr>` : ''}${i.taxPct ? `<tr><td colspan="2">Tax ${i.taxPct}%</td><td class="num">${inr(t.tax)}</td></tr>` : ''}
    <tr class="tot"><td colspan="2">Total</td><td class="num">${inr(t.total)}</td></tr><tr><td colspan="2">Paid</td><td class="num">${inr(p)}</td></tr><tr class="tot"><td colspan="2">Balance due</td><td class="num">${inr(t.total - p)}</td></tr></table>
    ${S.upi ? `<p>Pay by UPI: <b>${esc(S.upi)}</b></p>` : ''}<p><small>Thank you for ordering with ${esc(S.shop)}! 🎂</small></p></div>
    <div class="btns one noprint"><button class="btn" data-act="shareinv" data-id="${esc(i.id)}">💬 Send PDF on WhatsApp</button></div>
    <div class="btns noprint"><button class="btn sec" data-act="saveinv" data-id="${esc(i.id)}">⬇️ Save PDF</button><button class="btn sec" data-act="printinv">🖨️ Print</button></div>
    <div class="note noprint">${ON_PHONE ? `Choose WhatsApp in the list, then ${esc(i.cust.name) || 'the customer'}. The invoice goes as a PDF file.` : 'The PDF is saved on this computer and the customer’s WhatsApp chat opens. Attach the PDF there.'} Nothing is sent until you tap send.</div>
    <div class="btns one noprint"><button class="btn red" data-act="delinv" data-id="${esc(i.id)}">Delete invoice</button></div>`;
  return { t: i.no, back: o ? 'order/' + o.id : 'invoices', html };
}

function pageNotes() {
  return { t: 'Cake notes', back: 'tools', fab: 'newnote', html: `<div class="card">${DB.notes.slice().sort((a, b) => b.date.localeCompare(a.date)).map(n => `<div class="item" data-go="note/${esc(n.id)}"><div><b>${esc(n.title)}</b><small>${esc(cust(n.custId).name || '')} · ${fdate(n.date)}</small></div>${n.photo ? `<img class="thumb" alt="Reference photo" src="${n.photo}">` : ''}</div>`).join('') || '<div class="empty">No notes yet. Use them to record what each customer wants.</div>'}</div>` };
}
function pageNote(idq) {
  const [id, q] = String(idq).split('?'), prm = new URLSearchParams(q || '');
  const n = DB.notes.find(x => x.id === id) || { f: {}, title: '', text: '', date: today(), custId: '', orderId: prm.get('order') || '', photo: '' };
  const ord = DB.orders.find(o => o.id === n.orderId); if (ord && !n.custId) n.custId = ord.custId;
  ui.notePhoto = n.photo || '';
  const html = `<form data-form="note" data-id="${esc(n.id || '')}" class="card">
    <label>Title</label><input name="title" required maxlength="80" value="${esc(n.title || (ord ? ord.cake + ' – customization' : ''))}">
    <div class="grid2"><div><label>Customer</label><select name="custId"><option value="">—</option>${DB.customers.map(c => `<option value="${esc(c.id)}"${c.id === n.custId ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
    <div><label>Order</label><select name="orderId"><option value="">—</option>${DB.orders.filter(live).slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60).map(o => `<option value="${esc(o.id)}"${o.id === n.orderId ? ' selected' : ''}>${esc(cust(o.custId).name)} · ${esc(o.cake)}</option>`).join('')}</select></div></div>
    <label>Meeting date</label><input type="date" name="date" value="${esc(n.date)}">
    ${NOTE_FIELDS.map(([k, l]) => `<label>${l}</label><input name="f_${k}" maxlength="120" value="${esc(n.f[k] || '')}">`).join('')}
    <label>Other notes</label><textarea name="text" maxlength="2000">${esc(n.text)}</textarea>
    <label>Reference photo</label><input type="file" id="notePhotoIn" accept="image/*"><div id="notePhotoPrev">${n.photo ? `<img class="photo" alt="Reference" src="${n.photo}">` : ''}</div>
    <div class="btns"><button class="btn" type="submit">Save note</button>${n.id ? `<button class="btn red" type="button" data-act="delnote" data-id="${esc(n.id)}">Delete</button>` : ''}</div></form>`;
  return { t: n.id ? 'Edit note' : 'New note', back: 'notes', html };
}

function pageTrends() {
  const yt = ui.ytRes;
  const html = `
  <div class="card"><h3>Find trends</h3>
    <label>Search word or hashtag</label><input id="trQ" value="cake design" maxlength="60">
    <div class="btns"><button class="btn sec" data-act="igopen">📷 Instagram</button><button class="btn sec" data-act="ytopen">▶️ YouTube</button></div>
    <div class="note">Opens the app/website in a new tab. Only your search word is used. Instagram has no free trend feed, so note what you see in the watchlist below.</div></div>
  <div class="card"><h3>YouTube – most viewed this month</h3>
    <button class="btn" data-act="ytfetch">Fetch from YouTube</button>
    <div class="note">${DB.settings.yt ? 'Uses your own YouTube API key. Only the search word and key are sent; none of your business data.' : 'Needs a free YouTube API key (Settings & security).'}</div>
    ${yt ? (yt.err ? `<p class="out">${esc(yt.err)}</p>` : yt.map((v, i) => `<div class="item" data-act="ytsave" data-k="${i}"><div class="row"><img class="thumb" alt="" src="${esc(v.thumb)}"><div><b>${esc(v.title)}</b><small>${esc(v.channel)} · ${Number(v.views).toLocaleString('en-IN')} views</small></div></div><small>+ Save</small></div>`).join('')) : ''}</div>
  <form class="card" data-form="trend"><h3>Add to watchlist</h3>
    <div class="grid2"><div><label>Platform</label><select name="platform"><option>Instagram</option><option>YouTube</option><option>Other</option></select></div><div><label>Score (1–5)</label><input type="number" name="score" min="1" max="5" value="3"></div></div>
    <label>Trend / idea</label><input name="topic" required maxlength="100"><label>Note</label><input name="note" maxlength="160"><div class="btns one"><button class="btn" type="submit">Save</button></div></form>
  <div class="card"><h3>Watchlist</h3>${DB.trends.slice().sort((a, b) => b.score - a.score).map(t => `<div class="item" data-act="deltrend" data-id="${esc(t.id)}"><div><b>${esc(t.topic)}</b><small>${esc(t.platform)} · ${fdate(t.date)} ${esc(t.note)}</small></div><span class="badge">${'★'.repeat(t.score)}</span></div>`).join('') || '<div class="empty">Nothing saved yet.</div>'}<div class="note">Tap an item to remove it.</div></div>`;
  return { t: 'Trends', back: 'tools', html };
}

function pagePhotos() {
  const out = ui.imgOut;
  const html = `<div class="card"><h3>Bulk photo editor</h3><p class="note">Photos are processed on your phone and never uploaded.</p>
    <label>Choose photos</label><input type="file" id="imgFiles" accept="image/*" multiple>
    <div class="note" id="imgCount">${ui.imgFiles.length} selected</div>
    <div class="grid2"><div><label>Max width</label><select id="imgW"><option value="1080">1080 px (Instagram)</option><option value="1920">1920 px</option><option value="720">720 px (small)</option><option value="0">Keep size</option></select></div>
    <div><label>Format</label><select id="imgF"><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option><option value="image/png">PNG</option></select></div></div>
    <label>Quality <span id="imgQv">80</span>%</label><input type="range" id="imgQ" min="30" max="100" value="80">
    <label>Watermark text</label><input id="imgWM" maxlength="40" value="${esc(DB.settings.shop)}">
    <div class="btns one"><button class="btn" data-act="imgrun">Process photos</button></div></div>
  ${out.length ? `<div class="card"><h3>Results</h3>${out.map(r => `<div class="item"><div class="row"><img class="thumb" alt="Processed photo" src="${r.url}"><div><b>${esc(r.name)}</b><small>${kb(r.before)} → ${kb(r.blob.size)}</small></div></div><button class="btn sm" data-act="imgdl" data-k="${esc(r.name)}">Save</button></div>`).join('')}<div class="btns one"><button class="btn sec" data-act="imgshare">Share / save all</button></div></div>` : ''}`;
  return { t: 'Photo editor', back: 'tools', html };
}

function pageVideo() {
  const html = `<div class="card"><h3>Simple video editor</h3><p class="note">Trim a clip and add a caption. Runs on your phone. Export takes as long as the clip, so keep this screen open.</p>
    <label>Choose a video</label><input type="file" id="vidFile" accept="video/*">
    <video id="vid" controls playsinline class="${ui.vidUrl ? '' : 'hide'}"></video>
    <div id="vidTools" class="${ui.vidUrl ? '' : 'hide'}">
      <label>Start <span id="vSv">0.0</span> s</label><input type="range" id="vS" min="0" max="10" step="0.1" value="0">
      <label>End <span id="vEv">10.0</span> s</label><input type="range" id="vE" min="0" max="10" step="0.1" value="10">
      <label>Caption (optional)</label><input id="vCap" maxlength="80">
      <div class="btns one"><button class="btn" data-act="vidrun">Export clip</button></div></div>
    <div class="note" id="vidMsg"></div><div id="vidOutBox"></div></div>`;
  return { t: 'Video editor', back: 'tools', html };
}

/* ---------- help: one short silent video per feature, with the same steps in writing ----------
   The videos are this app's own files (help/<name>.mp4), made with made-up orders. They load only when opened. */
const HELP = [
  ['Orders', [
    ['order', '📞', 'Add a call or walk-in order', ['Tap Orders, then Call / walk-in.', 'Step 1: the customer. Step 2: the cake. Step 3: delivery and payment.', 'Check the total at the bottom and tap Save.']],
    ['whatsapp', '💬', 'Order from a WhatsApp message', ['Copy the messages in WhatsApp, or share the photo or chat to Bakers App.', 'In the app tap Orders, then From WhatsApp, and paste.', 'Tap Fill the order, check every step, then Save.']],
    ['bulk', '📥', 'Load many past orders', ['Tap Tools, then Past orders.', 'Choose your Excel or CSV file, or paste the rows. Customer name, Cake, Price and Delivery date are needed.', 'Check the list, then tap Add. Rows with a problem are left out and shown to you.', 'Made a mistake? Tap Undo this load.']],
    ['calendar', '📅', 'Calendar and daily cake limit', ['Tap Calendar to see how busy each day is.', 'Tap a day to see its orders, add one, or change the limit for that day.', 'A full day warns you. Pick the next free day, or tap Save anyway.']],
    ['manage', '🎂', 'Update an order and take payment', ['Tap an order to open it.', 'Tap a status as the cake moves along.', 'Tap Add payment received when the customer pays.', 'Edit order changes any detail.']],
    ['pictures', '📸', 'Customer photo, finished cake, before and after', ['In the order, tap Add customer photo and type what they asked for.', 'When the cake is ready, tap Add finished cake photo.', 'The before and after slide is made for you to save or share.']]
  ]],
  ['Money', [
    ['home', '🏠', 'Your dashboard', ['Home shows money in, money out, profit and what is still to collect.', 'Use the arrows to see another month.', 'Scroll down for reminders, popular cakes and what is coming up.']],
    ['money', '💰', 'Costs and profit', ['Payments on orders show here by themselves.', 'Tap + to add a cost, such as ingredients.', 'Use the buttons to see only money in or money out.']],
    ['reports', '📊', 'Reports and graphs', ['Tap Tools, then Reports.', 'Pick Monthly, Quarterly, 6 months or 12 months. Use the arrows to go back in time.', 'Tap a graph to see the amounts.', 'Tap Change graphs to choose the style and what to show. The app remembers it.']],
    ['invoice', '🧾', 'Make an invoice', ['Open an order and tap Create invoice.', 'Add a delivery charge, discount or tax if you need to, then tap Create.', 'Tap Send PDF on WhatsApp, choose WhatsApp, then the customer.', 'You can also save the PDF or print it.']]
  ]],
  ['Customers', [
    ['customers', '👥', 'Customer list', ['Tap Tools, then Customers.', 'See what each person has spent and still owes.', 'Tap a name to see all their orders.']],
    ['notes', '📝', 'Cake notes', ['Tap Tools, then Cake notes, then +.', 'Write down the flavour, theme, colours, allergies and budget.', 'Link the note to a customer or an order.']],
    ['reviews', '⭐', 'Reviews and review cards', ['Tap Tools, then Reviews, then Feedback from WhatsApp.', 'Tap Ask to open the customer’s chat with the question ready.', 'Copy their reply and paste it here, then tap the order. Check the stars for taste, presentation and creator, and save.', 'Tick the box only if the customer agrees to posting. Reviews under 4 stars stay private.', 'Tap Review card for a picture you can share.']]
  ]],
  ['Marketing', [
    ['flyer', '📣', 'Flyer and who to message', ['Tap Tools, then Flyer & outreach.', 'The app suggests customers who have not ordered for a while.', 'Type your new cakes and prices, then tap Make flyer.']],
    ['trends', '📈', 'Cake trends', ['Search Instagram or YouTube for ideas.', 'Save the good ones to your watchlist with a score.']],
    ['photos', '🖼️', 'Photo editor', ['Choose up to 60 photos.', 'Pick the size and your watermark, then tap Process photos.', 'Save or share the results.']],
    ['myvideos', '📺', 'Play all your reels and videos', ['Tap Tools, then Instagram & YouTube.', 'Choose your reels, or a whole folder on a laptop, then tap Play all. They play one after another.', 'For YouTube, save your channel link and tap Play all on YouTube.']],
    ['video', '🎬', 'Video editor', ['Choose a video from your phone.', 'Set where it starts and ends, and add a caption.', 'Tap Export clip and keep the screen open until it is done.']]
  ]],
  ['Safety', [
    ['brand', '🎨', 'Your name, logo and colours', ['Type your bakery name when you first open the app.', 'Tap Choose logo. The app takes its colours from your logo.', 'Want another colour? Tap one of the circles.', 'To change it later, tap Tools, then Settings, then Change.']],
    ['lock', '🔒', 'Business details and PIN lock', ['In Settings, fill in your shop details. They show on invoices.', 'Tap Set a PIN so other people cannot open the app.']],
    ['backup', '💾', 'Backup and restore', ['Your orders are only on this phone, so back up every month.', 'Tap Save monthly backup and choose a password you will remember.', 'To get everything back, tap Restore backup and pick the Export backup file.']],
    ['laptop', '💻', 'See it on your laptop', ['Send the monthly backup to your laptop.', 'On the laptop, open ' + new URL('dashboard.html', location.href).href + ' and add the file.', 'The laptop page only reads the file. It cannot change your orders.']]
  ]]
];
function pageHelp(id) {
  const all = HELP.flatMap(g => g[1]), k = all.findIndex(v => v[0] === id), v = all[k], next = all[k + 1];
  if (!v) return { t: 'Help videos', back: 'tools', html: `<div class="note helpnote">Short videos with no sound. They need the internet; the written steps do not.</div>${HELP.map(([g, l]) => `<div class="card"><h3>${esc(g)}</h3>${l.map(x => `<div class="item" data-go="help/${x[0]}"><b>${x[1]} ${esc(x[2])}</b><span>▶️</span></div>`).join('')}</div>`).join('')}` };
  return { t: v[2], back: 'help', html: `<div class="card"><video id="helpVid" class="helpvid" src="help/${v[0]}.mp4" controls autoplay muted playsinline></video><div class="note hide" id="helpErr" role="status">The video could not load. Check the internet and open this page again. The steps are below.</div></div>
  <div class="card"><h3>Steps</h3><ol class="helpsteps">${v[3].map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>
  <div class="btns${next ? '' : ' one'}"><button class="btn sec" data-go="help">All videos</button>${next ? `<button class="btn" data-go="help/${next[0]}">Next video</button>` : ''}</div>` };
}

function pageSettings() {
  const S = DB.settings, secure = window.isSecureContext, ext = [...new Set(performance.getEntriesByType('resource').map(r => { try { return new URL(r.name).origin; } catch (e) { return ''; } }).filter(o => o && o !== location.origin))];
  const html = `
  <div class="card"><div class="row"><div class="brandrow">${logoTag('logo')}<b>${esc(shopName())}</b></div><button class="chip" data-go="setup">Change</button></div><div class="note">Name, logo and colour of your app.</div></div>
  <form class="card" data-form="shop"><h3>Your business</h3>
    <label>Shop name</label><input name="shop" value="${esc(S.shop)}" maxlength="60">
    <div class="grid2"><div><label>Your name</label><input name="owner" value="${esc(S.owner)}" maxlength="60"></div><div><label>Phone</label><input name="phone" value="${esc(S.phone)}" maxlength="15" inputmode="tel"></div></div>
    <label>Address</label><input name="address" value="${esc(S.address)}" maxlength="120">
    <div class="grid2"><div><label>UPI ID (shown on invoices)</label><input name="upi" value="${esc(S.upi)}" maxlength="60"></div><div><label>FSSAI no.</label><input name="fssai" value="${esc(S.fssai)}" maxlength="20"></div></div>
    <label>Tax on invoices (%) – 0 if not GST registered</label><input type="number" name="gst" min="0" max="28" step="0.5" value="${S.gst}">
    <div class="btns one"><button class="btn" type="submit">Save</button></div></form>
  <div class="card"><h3>🔒 App lock</h3><p class="note">${secure ? '' : 'PIN lock needs a secure (https) connection. '}A PIN stops other people opening the app on your phone. Your phone screen lock is still your main protection.</p>
    ${S.pinHash ? `<div class="btns"><button class="btn sec" data-act="pinset">Change PIN</button><button class="btn red" data-act="pinoff">Remove PIN</button></div>` : `<div class="btns one"><button class="btn" data-act="pinset"${secure ? '' : ' disabled'}>Set a PIN</button></div>`}</div>
  ${driveCard()}<div class="card"><h3>💾 Monthly backup</h3><p class="note">Once a month, save a file named <b>${esc(monthlyName(monthlyTarget() || today().slice(0, 7)))}</b> (and a matching <b>_photos</b> file) and add them to the laptop dashboard. ${S.lastMonthly ? 'Last saved: <b>' + esc(monthLabel(S.lastMonthly)) + '</b>.' : 'Not saved yet.'}</p>
    <div class="btns"><button class="btn" data-act="monthly">Save monthly backup</button><button class="btn sec" data-act="remmonth">📅 Remind me monthly</button></div>
    ${S.remDay ? `<p class="note">Reminder file made for the <b>${esc(S.remDay)}${ordinal(S.remDay)}</b> of every month at <b>${esc(S.remTime || '20:00')}</b>. Open the downloaded file once so your calendar adds it.</p>` : ''}</div>
  <div class="card"><h3>💾 Backup</h3><p class="note">${driveOn() ? 'This file is an extra copy, besides your Google Drive.' : 'Your data exists only on this phone.'} If you clear browser data or lose the phone it is gone, so back up often.</p>
    <div class="btns"><button class="btn" data-act="export">Export backup</button><button class="btn sec" data-act="import">Restore backup</button></div><input type="file" id="impFile" class="hide" accept=".json,application/json">
    <div class="btns one"><button class="btn sec" data-act="persist">Ask phone to keep my data safe</button></div></div>
  <form class="card" data-form="yt"><h3>▶️ YouTube key (optional)</h3><p class="note">Only used for the Trends search. Create a free key limited to “YouTube Data API v3”. It is stored only on this phone.</p>
    <input name="yt" type="password" autocomplete="off" placeholder="${S.yt ? 'Key saved – type to replace' : 'Paste key'}" maxlength="80"><div class="btns"><button class="btn" type="submit">Save key</button><button class="btn sec" type="button" data-act="ytclear">Remove key</button></div></form>
  <div class="card"><h3>🛡️ Privacy check</h3><p class="note"><a href="privacy.html">Read the privacy policy</a></p><dl class="kv"><dt>Secure context</dt><dd class="${secure ? 'ok' : 'warn'}">${secure ? 'Yes (https/localhost)' : 'No – use https'}</dd>
    <dt>Offline app</dt><dd>${'serviceWorker' in navigator ? 'Supported' : 'Not supported'}</dd>
    <dt>Allowed sites</dt><dd>Only Google (googleapis.com, i.ytimg.com): your own Drive if you connect it, and YouTube if you add a key. Enforced by the browser</dd>
    <dt>Contacted this session</dt><dd class="${ext.length ? 'warn' : 'ok'}">${ext.length ? esc(ext.join(', ')) : 'No outside sites'}</dd></dl></div>
  <div class="card"><h3>Data</h3><div class="btns one">${S.demo ? '<button class="btn sec" data-act="cleardemo">Clear demo data</button>' : ''}<button class="btn red" data-act="eraseall">Erase everything on this phone</button></div></div>`;
  return { t: 'Settings', back: 'tools', html };
}

const routes = { reports: pageReports, setup: pageSetup, home: pageHome, orders: pageOrders, calendar: pageCalendar, order: pageOrder, import: pageImport, money: pageMoney, tools: pageTools, customers: pageCustomers, customer: pageCustomer, invoices: pageInvoices, invoice: pageInvoice, notes: pageNotes, note: pageNote, reviews: pageReviews, feedback: pageFeedback, outreach: pageOutreach, trends: pageTrends, photos: pagePhotos, video: pageVideo, myvideos: pageMyVideos, settings: pageSettings, help: pageHelp, bulk: pageBulk };
const TABS = [['home', '🏠', 'Home'], ['orders', '🎂', 'Orders'], ['calendar', '📅', 'Calendar'], ['money', '💰', 'Money'], ['tools', '☰', 'Tools']];
const tabOf = r => ({ order: 'orders', home: 'home', orders: 'orders', calendar: 'calendar', money: 'money' }[r] || 'tools');

function render(keep) {
  const y = window.scrollY, page = (routes[ui.route] || pageHome)(ui.id);
  $('#app').innerHTML = `<header class="top">${page.back ? `<button class="iconbtn" data-go="${esc(page.back)}" aria-label="Back">‹</button>` : logoTag('logo')}<h1>${esc(page.t)}</h1></header><main>${page.html}</main>
  ${page.fab ? `<button class="fab" data-act="${page.fab}" aria-label="Add">+</button>` : ''}
  <nav class="tabs${page.bare ? ' hide' : ''}">${TABS.map(([k, ic, l]) => `<button data-go="${k}" class="${tabOf(ui.route) === k ? 'on' : ''}"><span>${ic}</span>${l}</button>`).join('')}</nav>`;
  window.scrollTo(0, keep ? y : 0);
  bindAfter();
}
function route() { const h = (location.hash.slice(2) || 'home'), i = h.indexOf('/'); ui.route = i < 0 ? h : h.slice(0, i); ui.id = i < 0 ? '' : h.slice(i + 1); if (!DB.settings.shop) ui.route = 'setup'; if (ui.route !== 'setup' && ui.setup) { ui.setup = 0; paint(DB.settings.color); } if (tabOf(ui.route) === ui.route) ui.oback = ui.route === 'calendar' ? 'calendar' : 'orders'; closeSheet(); render(); saveLast(); if (ui.route === 'import') loadShare(); if (ui.route === 'myvideos' && ui.vq) showReel(ui.vq.i, false); }
/* Android can close the app in the background. Reopening within 30 minutes returns to the same page, with Home behind it. */
const leaveSetup = () => { ui.setup = 0; loadBrand(); if (location.hash === '#/home') route(); else location.hash = '#/home'; };
const LAST = 'bka_last', LAST_MS = 30 * 60000;
function saveLast() { try { localStorage.setItem(LAST, JSON.stringify({ h: ui.route + (ui.id ? '/' + ui.id : ''), t: Date.now() })); } catch (e) { /* storage full: opens on Home */ } }
function resumeLast() {
  if (location.hash) return;
  try {
    const l = JSON.parse(localStorage.getItem(LAST)), age = l ? Date.now() - l.t : -1;
    if (age >= 0 && age < LAST_MS && l.h !== 'home' && Object.hasOwn(routes, l.h.split('/')[0])) history.pushState(null, '', '#/' + l.h);
  } catch (e) { /* opens on Home */ }
}

/* ---------- forms & actions ---------- */
const SOURCES = ['WhatsApp', 'Online form', 'Phone call', 'Walk-in', 'Instagram', 'Other'], DRAFT = 'bka_draft';
/* a half-typed new order is kept on this phone for a day, in case Android closes the app (the camera often causes that) */
function readDraft() { try { const d = JSON.parse(localStorage.getItem(DRAFT)); return d && Date.now() - d.t < 864e5 ? d.v : null; } catch (e) { return null; } }
const dropDraft = () => localStorage.removeItem(DRAFT);
function keepDraft(f) { const v = Object.fromEntries([...new FormData(f)].filter(x => typeof x[1] === 'string')); v.name = v.cname; v.phone = v.cphone; v.step = f.dataset.at; try { if (v.cname || v.cphone || v.cake || v.details || v.price) localStorage.setItem(DRAFT, JSON.stringify({ t: Date.now(), v })); } catch (e) { /* storage full: no draft */ } }
/* The order form has 3 short steps: customer, cake, delivery and payment. It is one form, so nothing typed is lost between steps. */
const STEPS = ['Customer', 'Cake', 'Delivery & payment'];
function orderSheet(o, pre, hint, imp) {
  const c = o ? cust(o.custId) : { name: (pre && pre.name) || '', phone: (pre && pre.phone) || '' }, v = o || { cake: '', details: '', weight: 1, price: '', cc: '', cn: '', dc: '', date: today(), delivery: '', time: '17:00', address: '', msg: '', notes: '', ...pre };
  openSheet(`<h2 id="stepTitle" tabindex="-1">${o ? 'Edit order' : 'New order'}</h2>
  <div class="steps">${STEPS.map((t, k) => `<button type="button" data-act="ostep" data-k="${k + 1}"><b>${k + 1}</b>${esc(t)}</button>`).join('')}</div>
  <form data-form="order" data-id="${o ? esc(o.id) : ''}"${imp ? ' data-imp="1"' : ''}>
  <div data-step="1">${hint || ''}
    <label>Customer name</label><input name="cname" required list="custlist" maxlength="60" value="${esc(c.name)}"><datalist id="custlist">${DB.customers.map(x => `<option value="${esc(x.name)}">`).join('')}</datalist>
    <label>Phone (10 digits)</label><input name="cphone" inputmode="tel" maxlength="15" value="${esc(c.phone)}">
    <label>Order came by</label><select name="src">${opts(v.src || !o ? SOURCES : ['', ...SOURCES], v.src || (o ? '' : 'Phone call'))}</select></div>
  <div data-step="2">
    <div class="grid2 wide1"><div><label>Cake</label><input name="cake" required list="cakelist" maxlength="60" value="${esc(v.cake)}"><datalist id="cakelist">${CAKES.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div><div><label>Weight (kg)</label><input type="number" name="weight" required min="0.25" step="0.25" value="${v.weight}"></div></div>
    <label>Flavour / design details</label><input name="details" maxlength="900" value="${esc(v.details)}">
    <label>Message on cake</label><input name="msg" maxlength="80" value="${esc(v.msg)}">
    ${o ? '' : `<label>${imp ? 'More photos (optional)' : "Customer's photos (optional, up to 6)"}</label><input type="file" name="photos" accept="image/*" multiple>`}</div>
  <div data-step="3">
    <div class="grid2"><div><label>Delivery date</label><input type="date" name="delivery" required value="${esc(v.delivery)}"></div><div><label>Time</label><input type="time" name="time" value="${esc(v.time)}"></div></div>
    <div class="daynote hide" id="dayNote" role="status"></div>
    <label>Delivery address</label><input name="address" maxlength="160" value="${esc(v.address)}">
    <div class="${o ? '' : 'grid3'}"><div><label>Price (₹)</label><input type="number" name="price" required min="0" step="1" value="${v.price}"></div>${o ? '' : `<div><label>Advance (₹)</label><input type="number" name="advance" min="0" step="1" value="${num(v.advance) || ''}"></div><div><label>Paid by</label><select name="method">${opts(['UPI', 'Cash', 'Bank'], v.method)}</select></div>`}</div>
    <details${num(v.cc) || num(v.dc) || v.cn || v.notes ? ' open' : ''}><summary>Extra charges, notes and booking date</summary>
      <div class="grid2"><div><label>Customization (₹)</label><input type="number" name="cc" min="0" step="1" value="${esc(v.cc || '')}"></div><div><label>Charges are for</label><input name="cn" maxlength="80" value="${esc(v.cn || '')}"></div></div>
      <div class="grid2"><div><label>Delivery charge (₹)</label><input type="number" name="dc" min="0" step="1" value="${esc(v.dc || '')}"></div><div><label>Booked on</label><input type="date" name="date" required value="${esc(v.date)}"></div></div>
      <div class="note">No delivery charge is added for Yashone Infinitee home pickup.</div>
      <label>Notes</label><input name="notes" maxlength="500" value="${esc(v.notes)}"></details>
    <div class="ototal" id="oTotal" role="status"></div></div>
  <div class="btns stepbtns"><button class="btn sec" type="button" data-act="oback">Back</button><button class="btn sec" type="button" data-act="${o || imp ? 'close' : 'dropdraft'}">Cancel</button><button class="btn${o ? ' sec' : ''}" type="button" data-act="onext">Next</button><button class="btn" type="submit">Save</button></div></form>`);
  showStep(Math.min(3, Math.max(1, Math.round(num(v.step)) || 1)));
}
const orderForm = () => $('#sheet form[data-form=order]');
function showStep(n) {
  const f = orderForm(); if (!f) return; f.dataset.at = n;
  f.querySelectorAll('[data-step]').forEach(d => d.classList.toggle('hide', +d.dataset.step !== n));
  $('#sheet').querySelectorAll('.steps button').forEach(b => { const k = +b.dataset.k; b.classList.toggle('on', k === n); b.classList.toggle('done', k < n); if (k === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  const hide = (a, x) => f.querySelector(a).classList.toggle('hide', x);
  hide('[data-act=oback]', n === 1); hide('[data-act=close],[data-act=dropdraft]', n !== 1); hide('[data-act=onext]', n === 3); hide('[type=submit]', n !== 3 && !f.dataset.id);
  orderTotal(); dayNote(); $('.sheetbox').scrollTop = 0; $('#stepTitle').focus({ preventScroll: true });
}
/* going forward checks the steps being left; the first empty field is shown */
function goStep(n) {
  const f = orderForm(); if (!f) return;
  for (let k = +f.dataset.at; k < n; k++) { const bad = [...f.querySelectorAll('[data-step="' + k + '"] [name]')].find(e => !e.checkValidity()); if (bad) { if (+f.dataset.at !== k) showStep(k); bad.reportValidity(); return; } }
  showStep(n); if (!f.dataset.id && !f.dataset.imp) keepDraft(f);
}
function orderTotal() {
  const f = orderForm(), b = $('#oTotal'); if (!f || !b) return; const e = f.elements, o = DB.orders.find(x => x.id === f.dataset.id);
  const t = tot({ price: e.price.value, cc: Math.max(0, num(e.cc.value)), dc: Math.max(0, num(e.dc.value)), address: e.address.value }), p = o ? paid(o) : num(e.advance.value);
  b.innerHTML = `<span>Total <b>${inr(t)}</b></span><span>${t - p > 0 ? 'To collect' : 'Balance'} <b>${inr(t - p)}</b></span>`;
}
function paySheet(id) { const o = DB.orders.find(x => x.id === id); openSheet(`<h2>Payment received</h2><p class="mut">Balance ${inr(bal(o))}</p><form data-form="pay" data-id="${esc(id)}"><label>Amount (₹)</label><input type="number" name="amt" required min="1" step="1" value="${Math.max(0, bal(o))}"><div class="grid2"><div><label>Date</label><input type="date" name="date" required value="${today()}"></div><div><label>Method</label><select name="method"><option>UPI</option><option>Cash</option><option>Bank</option></select></div></div><div class="btns"><button class="btn" type="submit">Save</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`); }
function expSheet(e) { const v = e || { date: today(), cat: 'Ingredients', amt: '', note: '', method: 'UPI' }; openSheet(`<h2>${e ? 'Edit cost' : 'Add cost'}</h2><form data-form="exp" data-id="${e ? esc(e.id) : ''}"><label>Category</label><select name="cat">${opts(EXP_CATS, v.cat)}</select><div class="grid2"><div><label>Amount (₹)</label><input type="number" name="amt" required min="1" step="1" value="${v.amt}"></div><div><label>Date</label><input type="date" name="date" required value="${esc(v.date)}"></div></div><label>Paid by</label><select name="method">${opts(['UPI', 'Cash', 'Card', 'Bank'], v.method)}</select><label>Note</label><input name="note" maxlength="120" value="${esc(v.note)}"><div class="btns"><button class="btn" type="submit">Save</button>${e ? `<button class="btn red" type="button" data-act="delexp" data-id="${esc(e.id)}">Delete</button>` : '<button class="btn sec" type="button" data-act="close">Cancel</button>'}</div></form>`); }
function confirmSheet(msg, act, id) { openSheet(`<h2>Are you sure?</h2><p>${esc(msg)}</p><div class="btns"><button class="btn red" data-act="${act}" data-id="${esc(id || '')}">Yes</button><button class="btn sec" data-act="close">No</button></div>`); }

function calMonth(n) { ui.cal = addM(ui.cal, n); ui.day = ui.cal === mkey(today()) ? today() : ui.cal + '-01'; render(true); }
function setDay(n) { const S = DB.settings; S.days = { ...S.days }; if (n === null) delete S.days[ui.day]; else S.days[ui.day] = n; const kept = save(); closeSheet(); render(true); if (kept) toast('Saved'); }
const capMax = v => Math.min(99, Math.max(0, Math.round(num(v))));

const acts = {
  close: closeSheet,
  ostep: d => goStep(+d.k), onext: () => goStep(+orderForm().dataset.at + 1), oback: () => showStep(+orderForm().dataset.at - 1),
  mprev: () => { ui.month = addM(ui.month, -1); render(true); }, mnext: () => { ui.month = addM(ui.month, 1); render(true); },
  ofilter: d => { ui.ofilter = d.k; ui.olimit = 100; render(true); }, omore: () => { ui.olimit = (ui.olimit || 100) + 100; render(true); }, mtab: d => { ui.mtab = d.k; render(true); },
  neworder: () => { const v = readDraft(); orderSheet(null, v, v ? '<div class="banner">This is the order you had not finished. Add any photos again. Tap Cancel to clear it.</div>' : ''); }, dropdraft: () => { dropDraft(); closeSheet(); }, editorder: d => orderSheet(DB.orders.find(o => o.id === d.id)),
  setstatus: d => { const o = DB.orders.find(o => o.id === d.id), back = !live(o); o.status = d.k; const kept = save(); render(true); if (kept && back && live(o) && o.delivery >= today() && noRoom(o.delivery, dayCounts(o.id))) toast(fdate(o.delivery) + ' is now over your daily limit'); },
  calday: d => { ui.day = d.k; render(true); }, calprev: () => calMonth(-1), calnext: () => calMonth(1), caltoday: () => { ui.day = today(); ui.cal = mkey(ui.day); render(true); },
  calmax: () => openSheet(`<h2>Daily limit</h2><p class="mut">How many cakes can you make in a day? Every order counts as one cake.</p><form data-form="calmax"><label>Cakes a day (0 = no limit)</label><input type="number" name="max" inputmode="numeric" required min="0" max="99" step="1" value="${usualMax() || ''}"><div class="btns"><button class="btn" type="submit">Save</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`),
  calone1: () => openSheet(`<h2>${esc(longDate(ui.day))}</h2><p class="mut">Only this day changes. Orders already booked stay.</p><form data-form="calone"><label>Cakes on this day (0 = day off)</label><input type="number" name="max" inputmode="numeric" required min="0" max="99" step="1" value="${maxOn(ui.day) ?? ''}"><div class="btns"><button class="btn" type="submit">Save</button><button class="btn sec" type="button" data-act="caloff">Day off</button></div>${ownMax(ui.day) === null ? '' : `<div class="btns one"><button class="btn sec" type="button" data-act="calusual">Back to usual (${usualMax() ? cakes(usualMax()) : 'no limit'})</button></div>`}<div class="btns one"><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`),
  caloff: () => setDay(0), calusual: () => setDay(null),
  caladd: () => { const v = readDraft(); orderSheet(null, { ...v, delivery: ui.day }, v ? '<div class="banner">This is the order you had not finished, now for ' + esc(fdate(ui.day)) + '. Add any photos again. Tap Cancel to clear it.</div>' : ''); },
  usefree: d => { orderForm().elements.delivery.value = d.k; dayNote(); const f = orderForm(); if (!f.dataset.id && !f.dataset.imp) keepDraft(f); },
  addpay: d => paySheet(d.id),
  delpay: d => confirmSheet('Remove this payment?', 'delpay2', d.id + '|' + d.k),
  delpay2: d => { const [oid, pid] = d.id.split('|'), o = DB.orders.find(x => x.id === oid); o.pay = o.pay.filter(p => p.id !== pid); save(); closeSheet(); render(true); },
  delorder: d => confirmSheet('Delete this order and its payments? This cannot be undone.', 'delorder2', d.id),
  delorder2: d => { pdel(orderPhotoIds(DB.orders.find(o => o.id === d.id) || {})); DB.orders = DB.orders.filter(o => o.id !== d.id); DB.invoices = DB.invoices.filter(i => i.orderId !== d.id); save(); location.hash = '#/orders'; },
  newexp: () => expSheet(null), editexp: d => expSheet(DB.expenses.find(e => e.id === d.id)),
  delexp: d => { DB.expenses = DB.expenses.filter(e => e.id !== d.id); save(); closeSheet(); render(true); },
  mkinv: d => { const o = DB.orders.find(x => x.id === d.id); openSheet(`<h2>Create invoice</h2><form data-form="inv" data-id="${esc(o.id)}"><div class="grid2"><div><label>Delivery charge (₹)</label><input type="number" name="del" min="0" value="${isPickup(o.address) ? 0 : num(o.dc)}"></div><div><label>Discount (₹)</label><input type="number" name="disc" min="0" value="0"></div></div><label>Tax (%)</label><input type="number" name="tax" min="0" max="28" step="0.5" value="${DB.settings.gst}"><div class="btns"><button class="btn" type="submit">Create</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`); },
  printinv: () => window.print(),
  repprev: () => repMove(-1), repnext: () => repMove(1),
  reptap: d => { const r = ui.rep && ui.rep.rows[+d.k], el = $('#repSay'); if (!r || !el) return; el.innerHTML = `<b>${esc(r.m ? monthLabel(r.m) : r.l + ' ' + monthLabel(ui.rep.end))}</b> ${repSet().ser.map(k => `<span><i class="dot c-${REP_SER[k][1]}"></i>${REP_SER[k][0]} <b>${inr(r[k])}</b></span>`).join('')}`; document.querySelectorAll('.rep .hit').forEach((h, i) => h.classList.toggle('on', i === +d.k)); },
  repedit: () => { const S = repSet(), box = (n, k, l, on) => `<label class="chk"><input type="checkbox" name="${n}" value="${k}"${on ? ' checked' : ''}> ${l}</label>`; openSheet(`<h2>Change graphs</h2><form data-form="rep"><label>Graph style</label><select name="type">${Object.entries(REP_TYPES).map(([k, l]) => `<option value="${k}"${k === S.type ? ' selected' : ''}>${l}</option>`).join('')}</select><label>Show in the graph</label>${Object.entries(REP_SER).map(([k, v]) => box('ser', k, v[0], S.ser.includes(k))).join('')}<label>Show on this page</label>${Object.entries(REP_CARDS).map(([k, l]) => box('cards', k, l, S.cards.includes(k))).join('')}<div class="btns"><button class="btn" type="submit">Save</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`); },
  logopick: () => $('#logoIn').click(), logooff: () => { ui.newLogo = ''; ui.newColour = ''; ownSwatch(false); relook(); },
  saveinv: async d => { const i = DB.invoices.find(x => x.id === d.id); if (!i) return; try { const f = await invoicePdf(i); download(f.name, f); toast('Invoice PDF saved to your downloads'); } catch (e) { toast('Could not make the PDF. Please try again.'); } },
  shareinv: async d => {
    const i = DB.invoices.find(x => x.id === d.id); if (!i || ui.sharing) return; ui.sharing = true;
    try {
      const f = await invoicePdf(i), files = [f];
      if (ON_PHONE && navigator.canShare && navigator.canShare({ files })) {
        try { await navigator.share({ files }); } catch (e) { if (e.name !== 'AbortError') { download(f.name, f); toast('Could not open Share. The PDF is in your downloads; attach it in WhatsApp.'); } }
      } else {
        download(f.name, f); const n = waNum(i.cust.phone);
        toast(n ? 'PDF saved. Attach it in the WhatsApp chat.' : 'PDF saved. This customer has no phone number.');
        if (n) window.open(`https://wa.me/${n}?text=${encodeURIComponent(`Hi ${i.cust.name}, here is your invoice ${i.no} from ${DB.settings.shop}.`)}`, '_blank', 'noopener,noreferrer');
      }
    } catch (e) { toast('Could not make the PDF. Please try again.'); } finally { ui.sharing = false; }
  },
  delinv: d => { DB.invoices = DB.invoices.filter(i => i.id !== d.id); save(); location.hash = '#/invoices'; },
  newnote: () => { location.hash = '#/note/new'; },
  delnote: d => { DB.notes = DB.notes.filter(n => n.id !== d.id); save(); location.hash = '#/notes'; },
  deltrend: d => { DB.trends = DB.trends.filter(t => t.id !== d.id); save(); render(true); },
  igopen: () => { const q = ($('#trQ').value || 'cake').trim().replace(/[^\p{L}\p{N}]/gu, ''); window.open('https://www.instagram.com/explore/tags/' + encodeURIComponent(q) + '/', '_blank', 'noopener,noreferrer'); },
  ytopen: () => { const q = ($('#trQ').value || 'cake').trim(); window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(q), '_blank', 'noopener,noreferrer'); },
  ytfetch: ytFetch,
  ytsave: d => { const v = ui.ytRes[+d.k]; DB.trends.push({ id: uid(), platform: 'YouTube', topic: v.title.slice(0, 100), note: v.channel + ' · ' + v.views + ' views', score: 3, date: today() }); save(); toast('Saved to watchlist'); },
  imgrun: imgRun, imgdl: d => { const r = ui.imgOut.find(x => x.name === d.k); if (r) download(r.name, r.blob); },
  imgshare: async () => { const files = ui.imgOut.map(r => new File([r.blob], r.name, { type: r.blob.type })); try { if (navigator.canShare && navigator.canShare({ files })) await navigator.share({ files }); else ui.imgOut.forEach((r, i) => setTimeout(() => download(r.name, r.blob), i * 400)); } catch (e) { /* cancelled */ } },
  vidrun: vidRun,
  cleardemo: () => confirmSheet('Remove all demo orders, expenses, notes and trends? Your own entries stay.', 'cleardemo2'),
  cleardemo2: () => { const own = new Set(DB.orders.filter(o => !o.d).map(o => o.custId)); DB.customers.forEach(c => { if (own.has(c.id)) delete c.d; }); ['customers', 'orders', 'expenses', 'notes', 'trends', 'invoices'].forEach(k => { DB[k] = DB[k].filter(x => !x.d); }); DB.settings.demo = false; save(); closeSheet(); render(true); toast('Demo data cleared'); },
  eraseall: () => confirmSheet('Erase ALL data on this phone, including your orders and settings? Export a backup first.', 'eraseall2'),
  eraseall2: () => { localStorage.removeItem(KEY); try { indexedDB.deleteDatabase('bka_photos'); } catch (e) { /* none */ } DB = defaults(); save(); sessionStorage.removeItem(TOK); localStorage.removeItem(DIRTY); clearShare(); dropDraft(); closeSheet(); ui.setup = 0; loadBrand(); location.hash = '#/home'; route(); toast('All data erased'); },
  pinset: () => openSheet(`<h2>Set PIN</h2><form data-form="pin"><label>New PIN (4–6 digits)</label><input name="p1" type="password" inputmode="numeric" pattern="\\d{4,6}" required maxlength="6" autocomplete="off"><label>Repeat PIN</label><input name="p2" type="password" inputmode="numeric" pattern="\\d{4,6}" required maxlength="6" autocomplete="off"><div class="btns"><button class="btn" type="submit">Save PIN</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`),
  pinoff: () => { DB.settings.pinHash = ''; DB.settings.pinSalt = ''; save(); render(true); toast('PIN removed'); },
  export: () => openSheet(`<h2>Export backup</h2><p class="mut">Add a password to encrypt the file (recommended). Leave empty for a plain file.</p><form data-form="export"><label>Password (optional)</label><input name="pw" type="password" autocomplete="off" maxlength="60"><div class="btns"><button class="btn" type="submit">Export</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`),
  import: () => $('#impFile').click(),
  persist: async () => { try { toast((await navigator.storage.persist()) ? 'Phone will keep your data' : 'The phone did not grant it. Keep backups.'); } catch (e) { toast('Not supported here'); } },
  ytclear: () => { DB.settings.yt = ''; save(); render(true); toast('Key removed'); }
};

const forms = {
  calmax: d => { DB.settings.dayMax = capMax(d.max); const kept = save(); closeSheet(); render(true); if (kept) toast('Saved'); },
  calone: d => setDay(capMax(d.max)),
  order: (d, form) => {
    const picks = form.elements.photos ? [...form.elements.photos.files].slice(0, 6) : [];
    const { id, imp } = $('form[data-form=order]').dataset, name = d.cname.trim(), phone = d.cphone.trim();
    if (num(d.weight) <= 0 || num(d.price) < 0) return toast('Check weight and price');
    /* a full day asks once more; a quick double tap does not count as the second answer */
    if (dayNote() && (form.dataset.okday !== d.delivery || Date.now() - form.dataset.okat < 700)) { if (form.dataset.okday !== d.delivery) { form.dataset.okday = d.delivery; form.dataset.okat = Date.now(); } showStep(3); return toast(fdate(d.delivery) + (maxOn(d.delivery) ? ' is full' : ' is your day off') + '. Pick another day or tap Save anyway.'); }
    let made = null;
    const old = id && DB.orders.find(o => o.id === id), cur = old && DB.customers.find(x => x.id === old.custId), sameName = x => x.name.toLowerCase() === name.toLowerCase(), samePhone = x => !!phone && !!x.phone && waNum(x.phone) === waNum(phone);
    let c;
    if (cur && (sameName(cur) || samePhone(cur))) { c = cur; c.name = name; if (phone) c.phone = phone; } /* editing: a corrected name or number updates the customer */
    else c = DB.customers.find(samePhone) || DB.customers.find(x => sameName(x) && (!phone || !x.phone)); /* same name with another number is another person */
    if (!c) { c = { id: uid(), name, phone, address: d.address.trim() }; DB.customers.push(c); } else if (phone && !c.phone) c.phone = phone;
    const base = { custId: c.id, cake: d.cake.trim(), details: d.details.trim(), weight: num(d.weight), price: num(d.price), cc: Math.max(0, num(d.cc)), cn: String(d.cn || '').trim().slice(0, 80), dc: isPickup(d.address) ? 0 : Math.max(0, num(d.dc)), date: d.date, delivery: d.delivery, time: d.time, address: d.address.trim(), msg: d.msg.trim(), notes: d.notes.trim(), src: SOURCES.includes(d.src) ? d.src : '' };
    if (id) { const eo = DB.orders.find(o => o.id === id); Object.assign(eo, base); if (eo.lock) eo.lock = false; }
    else { const o = { id: uid(), status: 'new', pay: [], ...base }; if (num(d.advance) > 0) o.pay.push({ id: uid(), date: today(), amt: num(d.advance), method: d.method }); if (imp && ui.imp && ui.imp.confirmed) o.status = 'confirmed'; DB.orders.push(o); made = o; }
    if (ui.route === 'calendar') { ui.day = d.delivery; ui.cal = mkey(d.delivery); }
    const kept = save(); closeSheet(); render(true); toast('Order saved'); if (made && kept) { if (!imp) dropDraft(); if (imp || picks.length) finishOrder(made, picks, imp); }
  },
  pay: d => { const o = DB.orders.find(x => x.id === $('form[data-form=pay]').dataset.id); if (num(d.amt) <= 0) return; o.pay.push({ id: uid(), date: d.date, amt: num(d.amt), method: d.method }); save(); closeSheet(); render(true); toast('Payment added'); },
  exp: d => { const id = $('form[data-form=exp]').dataset.id, e = { cat: d.cat, amt: num(d.amt), date: d.date, method: d.method, note: d.note.trim() }; if (e.amt <= 0) return; if (id) Object.assign(DB.expenses.find(x => x.id === id), e); else DB.expenses.push({ id: uid(), ...e }); save(); closeSheet(); render(true); },
  inv: d => {
    const o = DB.orders.find(x => x.id === $('form[data-form=inv]').dataset.id), c = cust(o.custId), lines = [{ d: `${o.cake} ${o.weight} kg`, q: 1, r: o.price }]; if (num(o.cc) > 0) lines.push({ d: o.cn ? 'Customization: ' + o.cn : 'Customization charges', q: 1, r: num(o.cc) });
    if (num(d.del) > 0) lines.push({ d: 'Delivery charge', q: 1, r: num(d.del) });
    const yr = new Date().getFullYear(); DB.settings.invNo++;
    const inv = { id: uid(), no: `INV-${yr}-${String(DB.settings.invNo).padStart(4, '0')}`, orderId: o.id, date: today(), lines, discount: num(d.disc), taxPct: num(d.tax), cust: { name: c.name, phone: c.phone } };
    DB.invoices.push(inv); save(); closeSheet(); location.hash = '#/invoice/' + inv.id;
  },
  note: d => {
    const id = $('form[data-form=note]').dataset.id, f = {}; NOTE_FIELDS.forEach(([k]) => { f[k] = (d['f_' + k] || '').trim(); });
    const n = { title: d.title.trim(), custId: d.custId, orderId: d.orderId, date: d.date, f, text: d.text.trim(), photo: ui.notePhoto };
    if (id) Object.assign(DB.notes.find(x => x.id === id), n); else DB.notes.push({ id: uid(), ...n });
    save(); location.hash = '#/notes'; toast('Note saved');
  },
  trend: d => { DB.trends.push({ id: uid(), platform: d.platform, topic: d.topic.trim(), note: d.note.trim(), score: Math.min(5, Math.max(1, Math.round(num(d.score) || 3))), date: today() }); save(); render(true); },
  rep: () => { const f = $('form[data-form=rep]'), on = n => [...f.querySelectorAll(`[name=${n}]:checked`)].map(e => e.value), ser = on('ser'), cards = on('cards'); if (!ser.length || !cards.length) return toast('Tick at least one in each list'); DB.settings.rep = { ...repSet(), type: f.elements.type.value, ser, cards }; save(); closeSheet(); render(true); },
  setup: async d => {
    const S = DB.settings, name = d.shop.trim(), first = !S.shop; if (!name) return toast('Type your bakery name');
    const old = { ...S }; S.shop = name; S.logo = ui.newLogo || ''; S.color = colourOk(d.color);
    if (first) { S.owner = d.owner.trim(); S.phone = d.phone.trim(); S.upi = d.upi.trim(); if (d.demo && !DB.orders.length) seed(DB); }
    if (!save()) { DB.settings = old; return; }
    await loadBrand(); ui.setup = 0; if (first) leaveSetup(); else { location.hash = '#/settings'; } toast(first ? 'Welcome, ' + name : 'Saved');
  },
  shop: d => { const S = DB.settings; S.shop = d.shop.trim() || S.shop; S.owner = d.owner.trim(); S.phone = d.phone.trim(); S.address = d.address.trim(); S.upi = d.upi.trim(); S.fssai = d.fssai.trim(); S.gst = Math.min(28, Math.max(0, num(d.gst))); save(); toast('Saved'); },
  yt: d => { if (d.yt.trim()) { DB.settings.yt = d.yt.trim(); save(); render(true); toast('Key saved on this phone'); } },
  pin: async d => { if (d.p1 !== d.p2 || !/^\d{4,6}$/.test(d.p1)) return toast('PINs must match (4–6 digits)'); const h = await hashPin(d.p1); DB.settings.pinHash = h.hash; DB.settings.pinSalt = h.salt; save(); closeSheet(); render(true); toast('PIN set'); },
  export: async d => { try { const payload = JSON.stringify({ app: 'bakers-app', v: 1, at: new Date().toISOString(), data: DB, photos: await allPhotos() }); let blob, name = `bakers-app-backup-${today()}`; if (d.pw) { blob = new Blob([JSON.stringify(await encrypt(payload, d.pw))], { type: 'application/json' }); name += '-encrypted'; } else blob = new Blob([payload], { type: 'application/json' }); download(name + '.json', blob); closeSheet(); toast('Backup saved to your downloads'); } catch (e) { toast('Could not make the backup. Nothing was saved.', 1); } },
  restore: async d => { try { const j = ui.pendingImport; const txt = j.enc ? await decrypt(j, d.pw || '') : JSON.stringify(j); const obj = JSON.parse(txt); if (obj.kind === 'photos') await restorePhotos(obj); else await applyImport(obj); } catch (e) { toast('Wrong password or damaged file'); } },
  unlock: async d => { const S = DB.settings, until = +localStorage.getItem('bka_until') || 0; if (Date.now() < until) return $('#lockmsg').textContent = 'Too many tries. Wait ' + Math.ceil((until - Date.now()) / 1000) + 's'; const h = await hashPin(d.pin, S.pinSalt); if (h.hash === S.pinHash) { localStorage.removeItem('cc_fail'); $('#lock').classList.add('hide'); $('#lock').innerHTML = ''; } else { const n = (+localStorage.getItem('cc_fail') || 0) + 1; localStorage.setItem('cc_fail', n); if (n >= 5) localStorage.setItem('bka_until', Date.now() + 30000 * (n - 4)); $('#lockmsg').textContent = 'Wrong PIN'; } }
};

/* ---------- crypto: PIN hash and encrypted backups (Web Crypto, no libraries) ---------- */
const enc = s => new TextEncoder().encode(s);
/* in small pieces: one call with a whole photo backup overflows the browser's stack */
const b64e = u => { let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(t); };
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function hashPin(pin, saltB64) {
  const salt = saltB64 ? b64d(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const k = await crypto.subtle.importKey('raw', enc(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 200000 }, k, 256);
  return { hash: b64e(new Uint8Array(bits)), salt: b64e(salt) };
}
async function aesKey(pw, salt) { const k = await crypto.subtle.importKey('raw', enc(pw), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 250000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function encrypt(text, pw) { const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(pw, salt), enc(text)); return { app: 'bakers-app', enc: 1, salt: b64e(salt), iv: b64e(iv), data: b64e(new Uint8Array(ct)) }; }
async function decrypt(j, pw) { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(j.iv) }, await aesKey(pw, b64d(j.salt)), b64d(j.data)); return new TextDecoder().decode(pt); }
/* ---------- monthly backup file: bakersapp_<Month>_<Year>.json ---------- */
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthLabel = k => { const [y, m] = String(k).split('-').map(Number); return MONTH_NAMES[m - 1] ? MONTH_NAMES[m - 1] + ' ' + y : ''; };
const monthlyName = k => 'bakersapp_' + monthLabel(k).replace(' ', '_') + '.json';
function monthlyTarget() {
  const S = DB.settings; if (S.demo || !DB.orders.length) return null;
  const t = today(), cur = t.slice(0, 7), prev = addM(cur, -1), day = +t.slice(8, 10), last = S.lastMonthly || '';
  if (day >= 25 && last < cur) return cur;
  if (day <= 10 && last < prev && DB.orders.some(o => mkey(o.date) === prev)) return prev;
  return null;
}
function monthlyCard() {
  const k = monthlyTarget(); if (!k) return '';
  return `<div class="card remind"><div class="row"><h3>💾 Monthly backup</h3><button class="chip" data-act="monthly" data-key="${k}">Save file</button></div><div class="note">Save <b>${esc(monthLabel(k))}</b> and add it to your laptop dashboard.</div></div>`;
}
const photosName = k => monthlyName(k).replace('.json', '_photos.json');
const sealed = async (obj, pw, extra) => new Blob([pw ? JSON.stringify({ ...(await encrypt(JSON.stringify(obj), pw)), ...extra }) : JSON.stringify(obj)], { type: 'application/json' });
const monthlyBlob = (k, pw) => sealed({ app: 'bakers-app', v: 1, at: new Date().toISOString(), month: k, data: DB }, pw, { month: k });
const photosBlob = (k, pw, photos) => sealed({ app: 'bakers-app', v: 1, kind: 'photos', at: new Date().toISOString(), month: k, photos }, pw, { month: k, kind: 'photos' });
async function monthlyFiles(k, pw, withPhotos) {
  const files = [{ name: monthlyName(k), blob: await monthlyBlob(k, pw) }];
  if (withPhotos) { const ph = await allPhotos(); if (Object.keys(ph).length) files.push({ name: photosName(k), blob: await photosBlob(k, pw, ph) }); }
  return files;
}
async function restorePhotos(obj) {
  let n = 0; for (const [pid, u] of Object.entries(obj.photos || {})) if (typeof u === 'string' && u.startsWith('data:image/')) { await pput(pid, dataBlob(u)); n++; }
  closeSheet(); render(); toast(n + ' photo' + (n === 1 ? '' : 's') + ' restored');
}
function markMonthly(k) { if (k > (DB.settings.lastMonthly || '')) { DB.settings.lastMonthly = k; save(); } }
async function applyImport(obj) {
  const d = obj && obj.data;
  if (!d || d.v !== 1 || !['customers', 'orders', 'expenses', 'invoices', 'notes', 'trends'].every(k => Array.isArray(d[k]))) throw new Error('bad');
  for (const [pid, u] of Object.entries(obj.photos || {})) if (typeof u === 'string' && u.startsWith('data:image/')) await pput(pid, dataBlob(u));
  DB = { ...defaults(), ...d, settings: { ...defaults().settings, ...d.settings } }; delete DB.settings.sign; delete DB.settings.menu; delete DB.settings.orderUrl; DB.settings.color = colourOk(DB.settings.color); await loadBrand(); save(); closeSheet(); if (ui.route === 'setup' && DB.settings.shop) leaveSetup(); else route(); toast('Backup restored');
}

/* ---------- copy in the baker's own Google Drive (only if they connect it) ----------
   Google's own page asks for the account and permission; this app never sees the password. The "drive.file" permission covers
   only files this app made. The access pass lasts about an hour and is never stored in the data or in a backup. */
const DRIVE_ID = ($('meta[name=google-client-id]') || {}).content || '', DRIVE = 'https://www.googleapis.com/', TOK = 'bka_pass', GO = 'bka_go', DIRTY = 'bka_dirty';
const driveReady = () => /^[\w-]+\.apps\.googleusercontent\.com$/.test(DRIVE_ID), driveOn = () => driveReady() && !!DB.settings.drive;
function pass() { try { const t = JSON.parse(sessionStorage.getItem(TOK)); return t && t.end > Date.now() ? t.t : ''; } catch (e) { return ''; } }
const ago = t => { const d = new Date(t); return isNaN(d) ? 'an unknown date' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }); };
function driveChanged() {
  if (driveChanged.skip) return; try { localStorage.setItem(DIRTY, '1'); } catch (e) { /* full */ }
  clearTimeout(driveChanged.t); driveChanged.t = setTimeout(() => { if (driveOn() && pass()) driveSave(true); }, 20000);
}
const quietSave = () => { driveChanged.skip = 1; try { return save(); } finally { driveChanged.skip = 0; } };
function driveAsk(go) {
  if (!navigator.onLine) return toast('Connect to the internet first');
  const state = b64e(crypto.getRandomValues(new Uint8Array(18))).replace(/[^\w]/g, 'x'); sessionStorage.setItem(GO, JSON.stringify({ state, go, t: Date.now() }));
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth'), mail = (DB.settings.drive || {}).mail;
  u.search = new URLSearchParams({ client_id: DRIVE_ID, redirect_uri: new URL('index.html', location.href.split('#')[0]).href, response_type: 'token', scope: 'https://www.googleapis.com/auth/drive.file', state, ...(mail ? { login_hint: mail } : { prompt: 'select_account' }) }); location.assign(u.href);
}
/* coming back from Google: the pass is taken out of the address at once, and only accepted if this app asked for it */
function driveBack() {
  if (!/^#(.*&)?(access_token|error)=/.test(location.hash)) return; const q = new URLSearchParams(location.hash.slice(1)); let w = null; try { w = JSON.parse(sessionStorage.getItem(GO)); } catch (e) { /* none */ }
  sessionStorage.removeItem(GO); history.replaceState(null, '', location.pathname + '#/' + (DB.settings.shop ? 'settings' : 'setup'));
  if (!w || q.get('state') !== w.state || Date.now() - w.t > 15 * 60000) return () => toast('Google sign-in did not finish. Please try again.', 1);
  if (!q.get('access_token')) return () => toast('Google Drive was not connected. Nothing was changed.', 1);
  if (!(q.get('scope') || '').includes('drive.file')) return () => toast('Please tick the Google Drive box when Google asks.', 1);
  sessionStorage.setItem(TOK, JSON.stringify({ t: q.get('access_token'), end: Date.now() + Math.max(60, num(q.get('expires_in')) - 120) * 1000 })); return () => w.go === 'restore' ? driveFetch() : driveSave(false);
}
async function gd(path, o = {}) {
  const r = await fetch(path.startsWith(DRIVE) ? path : DRIVE + path, { ...o, headers: { Authorization: 'Bearer ' + pass(), ...o.headers }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(120000) });
  if (r.status === 401) { sessionStorage.removeItem(TOK); throw new Error('pass'); } if (!r.ok) throw new Error(r.status === 403 && /quota/i.test(await r.text()) ? 'full' : 'drive'); return r;
}
async function driveFiles() { const q = "appProperties has { key='app' and value='bakers-app' } and trashed=false", j = await (await gd('drive/v3/files?' + new URLSearchParams({ q, orderBy: 'modifiedTime desc', fields: 'files(id,modifiedTime,appProperties)', pageSize: '20' }))).json(); return k => (j.files || []).find(f => (f.appProperties || {}).kind === k); }
async function drivePut(old, kind, name, obj) {
  const body = new Blob([JSON.stringify(obj)], { type: 'application/json' }), r = await gd('upload/drive/v3/files' + (old ? '/' + encodeURIComponent(old.id) : '') + '?uploadType=resumable&fields=id', { method: old ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, ...(old ? {} : { mimeType: 'application/json', appProperties: { app: 'bakers-app', kind } }) }) }), to = r.headers.get('Location') || '';
  if (!to.startsWith(DRIVE)) throw new Error('drive'); return (await (await gd(to, { method: 'PUT', body })).json()).id;
}
const driveWhy = e => toast(e.message === 'pass' ? 'Please sign in to Google again' : e.message === 'full' ? 'Your Google Drive is full. Free some space and try again.' : 'Could not reach Google Drive. Your data is safe on this phone. Try again later.', 1);
async function driveSave(auto, replace) {
  if (driveSave.busy) return; if (!pass()) return auto ? undefined : driveAsk('save'); driveSave.busy = 1; if (!auto) toast('Saving to Google Drive…');
  try {
    const find = await driveFiles(), data = find('data'), S = DB.settings, D = S.drive || {};
    if (data && data.id !== D.id && !replace) { if (!auto) openSheet(`<h2>Backup found</h2><p class="mut">Your Google Drive already has a Bakers App backup from <b>${esc(ago(data.modifiedTime))}</b>. Which one do you want to keep?</p><div class="btns one"><button class="btn" data-act="driveget">Bring that backup to this phone</button><button class="btn sec" data-act="driveover">Replace it with what is on this phone</button><button class="btn sec" data-act="close">Cancel</button></div>`); return; }
    const shop = shopName(), ids = DB.orders.flatMap(orderPhotoIds), sig = ids.length + ':' + ids.reduce((h, i) => { for (const c of i) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }, 7); let ph = D.ph || '';
    localStorage.removeItem(DIRTY); const id = await drivePut(data, 'data', shop + ' - Bakers App backup.json', { app: 'bakers-app', v: 1, at: new Date().toISOString(), data: DB });
    if (sig !== ph && ids.length) { await drivePut(find('photos'), 'photos', shop + ' - Bakers App photos.json', { app: 'bakers-app', v: 1, kind: 'photos', at: new Date().toISOString(), photos: await allPhotos() }); ph = sig; }
    let mail = D.mail || ''; if (!mail) try { mail = (await (await gd('drive/v3/about?fields=user(emailAddress)')).json()).user.emailAddress || ''; } catch (e) { /* only shown in Settings */ }
    DB.settings.drive = { id, ph, mail: String(mail).slice(0, 120), at: new Date().toISOString() }; quietSave(); if (!auto || ui.route === 'settings') render(true); if (!auto) toast('Saved to your Google Drive');
  } catch (e) { try { localStorage.setItem(DIRTY, '1'); } catch (x) { /* full */ } if (!auto) driveWhy(e); } finally { driveSave.busy = 0; }
}
async function driveFetch() {
  if (!pass()) return driveAsk('restore'); toast('Looking in your Google Drive…');
  try {
    const find = await driveFiles(), f = find('data'); if (!f) return toast('No Bakers App backup in this Google account', 1);
    ui.driveIn = { f, photos: find('photos') }; openSheet(`<h2>Restore from Google Drive</h2><p class="mut">Backup from <b>${esc(ago(f.modifiedTime))}</b>.${DB.orders.length ? ' This replaces everything on this phone.' : ''}</p><div class="btns"><button class="btn${DB.orders.length ? ' red' : ''}" data-act="drivego">Restore</button><button class="btn sec" data-act="close">Cancel</button></div>`);
  } catch (e) { driveWhy(e); }
}
acts.drivesave = () => driveSave(false); acts.driveget = () => { closeSheet(); driveFetch(); }; acts.driveover = () => { closeSheet(); driveSave(false, true); };
acts.drivego = async () => {
  const { f, photos } = ui.driveIn || {}; if (!f || acts.drivego.busy) return; acts.drivego.busy = 1; toast('Restoring…');
  try {
    const get = async x => JSON.parse(await (await gd('drive/v3/files/' + encodeURIComponent(x.id) + '?alt=media')).text()), o = await get(f), mail = (DB.settings.drive || {}).mail; if (o.app !== 'bakers-app') throw new Error('drive');
    const p = photos ? await get(photos) : null; driveChanged.skip = 1; await applyImport({ ...o, photos: p ? p.photos : {} });
    const D = DB.settings.drive || {}; DB.settings.drive = { id: f.id, ph: D.ph || '', mail: mail || D.mail || '', at: f.modifiedTime }; quietSave(); localStorage.removeItem(DIRTY);
  } catch (e) { driveWhy(e); } finally { driveChanged.skip = 0; acts.drivego.busy = 0; }
};
acts.driveoff = () => confirmSheet('Stop saving to Google Drive? The backup already in your Drive stays there; you can delete it in Google Drive.', 'driveoff2');
acts.driveoff2 = () => { delete DB.settings.drive; sessionStorage.removeItem(TOK); save(); closeSheet(); render(true); toast('Google Drive disconnected'); };
acts.drivelater = () => { DB.settings.driveNo = today(); save(); render(true); };
function driveHome() {
  if (!driveReady() || DB.settings.demo) return ''; const D = DB.settings.drive;
  if (D) return !pass() && localStorage.getItem(DIRTY) && Date.now() - new Date(D.at) > 864e5 ? `<div class="card remind"><div class="row"><h3>☁️ Google Drive backup</h3><button class="chip" data-act="drivesave">Save now</button></div><div class="note">Last saved ${esc(ago(D.at))}.</div></div>` : '';
  return !DB.orders.length || (DB.settings.driveNo && dayDiff(DB.settings.driveNo) > -30) ? '' : '<div class="card remind"><h3>☁️ Keep your orders safe</h3><div class="note">Save a copy in your own Google Drive, in case you lose this phone.</div><div class="btns"><button class="btn" data-act="drivesave">Connect Google Drive</button><button class="btn sec" data-act="drivelater">Later</button></div></div>';
}
function driveCard() {
  if (!driveReady()) return ''; const D = DB.settings.drive;
  return `<div class="card"><h3>☁️ Google Drive backup</h3><p class="note">${D ? `Connected${D.mail ? ' to <b>' + esc(D.mail) + '</b>' : ''}. Last saved <b>${esc(ago(D.at))}</b>.` : 'Save a copy of your orders, customers and photos in your own Google Drive, and get it back on a new phone. You sign in on Google’s page. The app can only see the files it makes, not your other files or your Gmail.'}</p>
    ${D ? '<div class="btns"><button class="btn" data-act="drivesave">Save now</button><button class="btn sec" data-act="driveget">Restore</button></div><div class="btns one"><button class="btn sec" data-act="driveoff">Disconnect</button></div>' : '<div class="btns one"><button class="btn" data-act="drivesave">Connect Google Drive</button></div>'}</div>`;
}

/* ---------- tools: YouTube, photos, video ---------- */
async function ytFetch() {
  const key = DB.settings.yt, q = ($('#trQ').value || 'cake design').trim();
  if (!key) { toast('Add your YouTube key in Settings first'); return; }
  ui.ytRes = { err: 'Loading…' }; render(true);
  try {
    const after = new Date(Date.now() - 30 * 864e5).toISOString(), o = { referrerPolicy: 'no-referrer', credentials: 'omit' };
    const r1 = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=viewCount&maxResults=10&regionCode=IN&publishedAfter=${encodeURIComponent(after)}&q=${encodeURIComponent(q)}&key=${encodeURIComponent(key)}`, o);
    const j1 = await r1.json(); if (!r1.ok) throw new Error((j1.error && j1.error.message) || 'Request failed');
    const ids = (j1.items || []).map(i => i.id.videoId).join(',');
    const j2 = ids ? await (await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${ids}&key=${encodeURIComponent(key)}`, o)).json() : { items: [] };
    const views = Object.fromEntries((j2.items || []).map(v => [v.id, v.statistics.viewCount]));
    ui.ytRes = (j1.items || []).map(i => ({ title: i.snippet.title, channel: i.snippet.channelTitle, thumb: (i.snippet.thumbnails.medium || i.snippet.thumbnails.default).url, views: views[i.id.videoId] || 0 }));
    if (!ui.ytRes.length) ui.ytRes = { err: 'No results.' };
  } catch (e) { ui.ytRes = { err: 'Could not load: ' + e.message }; }
  render(true);
}
async function imgRun() {
  if (!ui.imgFiles.length) return toast('Choose photos first');
  const maxW = +$('#imgW').value, fmt = $('#imgF').value, q = +$('#imgQ').value / 100, wm = $('#imgWM').value.trim(), ext = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' }[fmt];
  ui.imgOut.forEach(r => URL.revokeObjectURL(r.url)); ui.imgOut = [];
  for (const [i, f] of ui.imgFiles.entries()) {
    try {
      const bmp = await createImageBitmap(f); let w = bmp.width, h = bmp.height;
      if (maxW && w > maxW) { h = Math.round(h * maxW / w); w = maxW; }
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(bmp, 0, 0, w, h);
      if (wm) { const fs = Math.max(14, Math.round(w * 0.04)); x.font = `bold ${fs}px sans-serif`; x.textAlign = 'right'; x.textBaseline = 'bottom'; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = fs / 4; x.fillStyle = 'rgba(255,255,255,.9)'; x.fillText(wm, w - fs * 0.6, h - fs * 0.5); }
      const blob = await new Promise(r => c.toBlob(r, fmt, q));
      ui.imgOut.push({ name: `cake-${pad(i + 1)}.${ext}`, blob, url: URL.createObjectURL(blob), before: f.size });
    } catch (e) { toast('Skipped a photo that could not be read'); }
  }
  render(true);
}
function vidRun() {
  const v = $('#vid'), s = num($('#vS').value), e = num($('#vE').value), cap = $('#vCap').value.trim(), msg = $('#vidMsg');
  if (!v.src || e <= s) return toast('Pick a clip and set End after Start');
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { msg.textContent = 'This browser cannot export video. Try Chrome.'; return; }
  const sc = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight)), cw = Math.round(v.videoWidth * sc), ch = Math.round(v.videoHeight * sc), cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const x = cv.getContext('2d'), stream = cv.captureStream(30);
  try { v.captureStream().getAudioTracks().forEach(t => stream.addTrack(t)); } catch (err) { /* no audio */ }
  const mime = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)) || '', rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined), chunks = [];
  rec.ondataavailable = ev => ev.data.size && chunks.push(ev.data);
  rec.onstop = () => { const blob = new Blob(chunks, { type: rec.mimeType || 'video/webm' }), ext = blob.type.includes('mp4') ? 'mp4' : 'webm'; msg.textContent = 'Done: ' + kb(blob.size); $('#vidOutBox').innerHTML = `<div class="btns one"><button class="btn" data-act="viddl">Save clip</button></div>`; ui.vidOut = blob; ui.vidExt = ext; v.pause(); };
  const draw = () => {
    x.drawImage(v, 0, 0, cw, ch);
    if (cap) { const fs = Math.round(cw * 0.06); x.font = `bold ${fs}px sans-serif`; x.textAlign = 'center'; x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, ch - fs * 2, cw, fs * 1.6); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(cap, cw / 2, ch - fs * 1.2, cw * 0.94); }
    msg.textContent = `Exporting… ${Math.max(0, Math.round((v.currentTime - s) / (e - s) * 100))}%`;
    if (v.currentTime >= e || v.ended) { rec.stop(); return; } requestAnimationFrame(draw);
  };
  v.onseeked = () => { v.onseeked = null; rec.start(); v.play().then(() => requestAnimationFrame(draw)); }; v.currentTime = s;
}
acts.viddl = () => download('cake-video.' + (ui.vidExt || 'webm'), ui.vidOut);
acts.addref = d => openSheet(`<h2>Customer photo</h2><form data-form="ref" data-id="${esc(d.id)}"><label>Photo the customer sent</label><input type="file" name="photo" accept="image/*" required><label>Their instructions</label><textarea name="ins" rows="4" maxlength="400" placeholder="e.g. same design, pink roses, no nuts"></textarea><div class="btns"><button class="btn" type="submit">Save</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`);
acts.addafter = () => $('#afterIn').click();
acts.editreview = d => reviewSheet(DB.orders.find(o => o.id === d.id));
acts.delreview = d => { delete DB.orders.find(o => o.id === d.id).review; save(); closeSheet(); render(true); toast('Review removed'); };
acts.reviewcard = async d => {
  const o = DB.orders.find(x => x.id === d.id); if (!o || !o.review || !o.review.pub) return toast('Tick “customer is OK with posting” first');
  ui.cardBlob = await makeCard(o); ui.cardName = 'review-card.jpg'; const u = URL.createObjectURL(ui.cardBlob);
  openSheet(`<h2>Review card</h2><img class="photo slide" alt="Review card" src="${u}"><div class="btns"><button class="btn" data-act="cardsave">Save card</button><button class="btn sec" data-act="cardshare">Share</button></div><div class="btns one"><button class="btn sec" data-act="close">Close</button></div>`);
};
acts.cardsave = () => ui.cardBlob && download(ui.cardName || 'review-card.jpg', ui.cardBlob);
acts.cardshare = async () => { if (!ui.cardBlob) return; const f = new File([ui.cardBlob], ui.cardName || 'review-card.jpg', { type: 'image/jpeg' }); try { if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); else download(f.name, ui.cardBlob); } catch (e) { /* cancelled */ } };
acts.monthly = d => {
  const k = /^\d{4}-\d{2}$/.test(d.key || '') ? d.key : (monthlyTarget() || today().slice(0, 7)); ui.monthKey = k;
  openSheet(`<h2>Monthly backup</h2><p class="mut">This saves <b>${esc(monthlyName(k))}</b> with your orders, money, customers and reviews, and a second file <b>${esc(photosName(k))}</b> with your photos. Add a password to lock both (recommended). You type the same password on the laptop.</p><form data-form="monthly"><label>Password (optional)</label><input name="pw" id="mpw" type="password" autocomplete="off" maxlength="60"><label class="chk"><input type="checkbox" name="ph" id="mph" checked> Also save the photos file</label><div class="btns"><button class="btn" type="submit">Save to phone</button><button class="btn sec" type="button" data-act="monthlyshare">Send to laptop…</button></div><div class="btns one"><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`);
};
acts.monthlyshare = async () => {
  const k = ui.monthKey, pw = ($('#mpw') || {}).value || '', ph = !!($('#mph') || {}).checked;
  try {
    const files = await monthlyFiles(k, pw, ph); let shared = false;
    for (const type of ['application/json', 'text/plain']) { const list = files.map(f => new File([f.blob], f.name, { type })); if (navigator.canShare && navigator.canShare({ files: list })) { await navigator.share({ files: list }); shared = true; break; } }
    if (!shared) for (const f of files) { download(f.name, f.blob); await new Promise(r => setTimeout(r, 500)); }
    markMonthly(k); closeSheet(); render(true); toast(shared ? files.length + ' file' + (files.length > 1 ? 's' : '') + ' sent' : 'Saved to your downloads');
  } catch (e) { if (e && e.name === 'AbortError') return; toast('Could not open Share. Use Save to phone.'); }
};
acts.remmonth = () => openSheet(`<h2>Monthly backup reminder</h2><p class="mut">This makes a calendar reminder that repeats every month. Your phone's calendar then reminds you, even when the app is closed. It contains no customer data.</p><form data-form="remmonth"><div class="grid2"><div><label>Day of the month (1 to 28)</label><input name="day" type="number" min="1" max="28" step="1" value="${esc(DB.settings.remDay || 25)}" required></div><div><label>Time</label><input name="time" type="time" value="${esc(DB.settings.remTime || '20:00')}" required></div></div><div class="btns"><button class="btn" type="submit">Make reminder</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`);
acts.calone = d => { const o = DB.orders.find(x => x.id === d.id); if (o) { download('cake-order-' + o.delivery + '.ics', makeIcs([o])); toast('Open the downloaded file to add it to your calendar'); } };
acts.calall = () => { const r = reminders(), l = [...r.overdue, ...r.today, ...r.tomorrow]; if (l.length) { download('upcoming-orders.ics', makeIcs(l)); toast('Open the downloaded file to add them to your calendar'); } };
acts.outmsg = d => { (DB.settings.out = DB.settings.out || {})[d.id] = today(); save(); toast('Marked as messaged. Attach the flyer in WhatsApp.'); };
acts.outskip = d => { (DB.settings.out = DB.settings.out || {})[d.id] = today(); save(); render(true); };
acts.flyshare = () => { ui.cardBlob = ui.flyBlob; ui.cardName = 'new-cakes-flyer.jpg'; acts.cardshare(); };
forms.flyer = async d => {
  const items = [0, 1, 2, 3].map(i => ({ n: (d['n' + i] || '').trim(), p: (d['p' + i] || '').trim(), f: d['fp' + i] })).filter(x => x.n);
  if (!items.length) return toast('Type at least one cake name');
  DB.settings.fly = { head: (d.head || '').trim(), offer: (d.offer || '').trim(), items: items.map(({ n, p }) => ({ n, p })) }; save();
  try {
    ui.flyBlob = ui.cardBlob = await makeFlyer(DB.settings.fly, items.map(x => x.f)); ui.cardName = 'new-cakes-flyer.jpg'; const u = URL.createObjectURL(ui.cardBlob);
    openSheet(`<h2>Your flyer</h2><img class="photo slide" alt="New cakes flyer" src="${u}"><div class="btns"><button class="btn" data-act="cardsave">Save flyer</button><button class="btn sec" data-act="cardshare">Share</button></div><div class="note">Share opens your phone's share list. Pick WhatsApp and then the customer.</div><div class="btns one"><button class="btn sec" data-act="close">Close</button></div>`);
  } catch (e) { toast('Could not make the flyer'); }
};
forms.monthly = async d => {
  const k = ui.monthKey;
  try { const files = await monthlyFiles(k, d.pw, !!d.ph); for (const f of files) { download(f.name, f.blob); await new Promise(r => setTimeout(r, 500)); } markMonthly(k); closeSheet(); render(true); toast(files.length + ' file' + (files.length > 1 ? 's' : '') + ' saved to your downloads'); }
  catch (e) { toast('Could not save the file'); }
};
forms.remmonth = d => {
  const day = Math.min(28, Math.max(1, Math.round(num(d.day)) || 25)), time = /^\d{2}:\d{2}$/.test(d.time || '') ? d.time : '20:00';
  DB.settings.remDay = day; DB.settings.remTime = time; save(); download('bakers-app-monthly-backup-reminder.ics', monthlyIcs(day, time)); closeSheet(); render(true); toast('Open the downloaded file to add the reminder to your calendar');
};
forms.review = d => {
  const o = DB.orders.find(x => x.id === $('form[data-form=review]').dataset.id); if (!o) return;
  const one = v => { const n = Math.round(num(v)); return n >= 1 && n <= 5 ? n : 0; }, got = {}; CATS.forEach(([k]) => { if (one(d[k])) got[k] = one(d[k]); });
  const vals = Object.values(got), all = vals.length ? Math.round(sum(vals) / vals.length) : one(d.stars); if (!all) return toast('Tap the stars first');
  const pub = !!d.pub && all >= 4; o.review = { stars: all, ...got, text: (d.text || '').trim(), imp: (d.imp || '').trim(), pub, date: (o.review && o.review.date) || today() };
  const kept = save(), fb = ui.route === 'feedback'; if (fb) ui.fb = null; closeSheet(); if (fb) location.hash = '#/order/' + o.id; else render(true);
  if (kept) toast(d.pub && !pub ? 'Saved and kept private. Only 4 and 5 star reviews can be posted.' : 'Review saved');
};
acts.delphoto = d => confirmSheet('Remove this photo? This cannot be undone.', 'delphoto2', d.id);
acts.delphoto2 = async d => { const [oid, kind, pid] = d.id.split('|'), o = DB.orders.find(x => x.id === oid); if (!o) return; if (kind === 'r') o.refs = (o.refs || []).filter(r => r.id !== pid); else o.after = (o.after || []).filter(p => p !== pid); await pdel([pid]); save(); closeSheet(); render(true); };
acts.slidesave = d => { const b = ui.slides && ui.slides[+d.k]; if (b) download(`before-after-${+d.k + 1}.jpg`, b); };
acts.slideshare = async d => { const b = ui.slides && ui.slides[+d.k]; if (!b) return; const f = new File([b], `before-after-${+d.k + 1}.jpg`, { type: 'image/jpeg' }); try { if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); else download(f.name, b); } catch (e) { /* cancelled */ } };
forms.ref = async (d, f) => {
  const o = DB.orders.find(x => x.id === f.dataset.id); if (!o) return;
  if (!d.photo || !d.photo.size) return toast('Choose a photo first');
  if ((o.refs || []).length >= 6) return toast('Up to 6 customer photos per order');
  try { const b = await shrink(d.photo, 1000, 0.8), id = uid(); await pput(id, b); (o.refs = o.refs || []).push({ id, ins: (d.ins || '').trim() }); save(); closeSheet(); render(true); toast('Photo saved'); } catch (e) { toast('Could not save that photo'); }
};


/* ---------- new order from WhatsApp: shared photos, exported chats or pasted messages, all read on this phone ---------- */
const FLAVOURS = ['Chocolate Truffle', 'Dutch Truffle', 'Belgian Chocolate', 'Dark Chocolate', 'White Chocolate', 'Choco Chip', 'Choco Vanilla', 'Black Forest', 'White Forest', 'Red Velvet', 'Butterscotch', 'Pineapple', 'Fresh Fruit', 'Mixed Fruit', 'Rasmalai', 'Gulab Jamun', 'Ferrero Rocher', 'Lotus Biscoff', 'Biscoff', 'Kitkat', 'Oreo', 'Coffee', 'Tiramisu', 'Mango', 'Strawberry', 'Blueberry', 'Raspberry', 'Orange', 'Lemon', 'Coconut', 'Caramel', 'Hazelnut', 'Pistachio', 'Paan', 'Cheesecake', 'Bento', 'Pinata', 'Photo Cake', 'Truffle', 'Vanilla', 'Chocolate'];
const MON3 = MONTH_NAMES.map(m => m.slice(0, 3).toLowerCase()), WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const addDays = (d, n) => { const x = new Date(d + 'T00:00'); x.setDate(x.getDate() + n); return isoD(x); };
const longDate = d => new Date(d + 'T00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
const realDate = (y, m, d) => { const x = new Date(y, m - 1, d); return x.getMonth() === m - 1 && x.getDate() === d ? isoD(x) : ''; };

/* chat text -> [{ day, who, text }]. Handles Android exports, iPhone exports and messages copied from the chat. */
function readChat(raw) {
  const lines = String(raw || '').replace(/[\u200e\u200f\ufeff]/g, '').replace(/[\u202f\u00a0]/g, ' ').split(/\r?\n/);
  const H = /^(?:\[(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?,? +\d{1,2}[:.]\d{2}(?:[:.]\d{2})? ?(?:[ap]\.?m\.?)?\] ?|(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4}),? +\d{1,2}[:.]\d{2}(?:[:.]\d{2})? ?(?:[ap]\.?m\.?)? - )(.*)$/i;
  const heads = lines.map(l => H.exec(l)), monthFirst = heads.some(h => h && +(h[2] || h[5]) > 12), out = [];
  lines.forEach((l, i) => {
    const h = heads[i];
    if (!h) { if (out.length) out[out.length - 1].text += '\n' + l; else if (l.trim()) out.push({ day: today(), who: '', text: l }); return; }
    const a = +(h[1] || h[4]), b = +(h[2] || h[5]), now = new Date(), yy = h[3] || h[6];
    let y = yy ? (+yy < 100 ? 2000 + +yy : +yy) : now.getFullYear(), day = monthFirst ? realDate(y, a, b) : realDate(y, b, a);
    if (!yy && day > addDays(today(), 1)) day = monthFirst ? realDate(y - 1, a, b) : realDate(y - 1, b, a);
    const m = /^([^:]{1,60}): ?(.*)$/.exec(h[7]);
    out.push({ day: day || today(), who: m ? m[1].trim() : null, text: m ? m[2] : '' });
  });
  return out.filter(m => m.who !== null);
}
function findDates(text, base) {
  const out = [], t = text.toLowerCase(), add = (i, d) => { if (d && d >= base) out.push([i, d]); };
  const guess = (i, m, d) => { const y = +base.slice(0, 4), a = realDate(y, m, d); if (a >= base) return add(i, a); const b = realDate(y + 1, m, d); if (b && b <= addDays(base, 180)) add(i, b); };
  let m, r = /\b(\d{1,2})([/-])(\d{1,2})(?:[/-](\d{4}|\d{2}))?\b(?!\s*(?:k\.?g|kilo|pound|lb))/g;
  while ((m = r.exec(t))) { if (!m[4] && (m[2] === '-' || m[0] === '24/7')) continue; if (m[4]) add(m.index, realDate(m[4].length === 2 ? 2000 + +m[4] : +m[4], +m[3], +m[1])); else guess(m.index, +m[3], +m[1]); }
  const mon = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:[a-z]*)';
  r = new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)?[ -]?' + mon + '\\b', 'g'); while ((m = r.exec(t))) guess(m.index, MON3.indexOf(m[2]) + 1, +m[1]);
  r = new RegExp('\\b' + mon + ' (\\d{1,2})(?:st|nd|rd|th)?\\b(?! ?(?:am|pm|:|kg))', 'g'); while ((m = r.exec(t))) guess(m.index, MON3.indexOf(m[1]) + 1, +m[2]);
  r = /\bday after tomorrow\b|\btomorrow\b|\btmrw?\b|\btoday\b|\btonight\b/g; while ((m = r.exec(t))) add(m.index, addDays(base, m[0].startsWith('day') ? 2 : /^tm|^tom/.test(m[0]) ? 1 : 0));
  r = new RegExp('\\b(' + WEEK.join('|') + ')\\b', 'g'); while ((m = r.exec(t))) add(m.index, addDays(base, ((WEEK.indexOf(m[1]) - new Date(base + 'T00:00').getDay() + 6) % 7) + 1));
  return out.sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
const WORDN = { one: 1, two: 2, three: 3, four: 4, five: 5, a: 1 };
function findWeights(text) {
  const out = [], t = text.toLowerCase(), r = /(\d+(?:\.\d+)?) ?(?:and (?:a )?half|1\/2|½) ?k(?:g|ilo)|(?:\b1\/2|½|\bhalf(?: a)?) ?k(?:g|ilo)|(\d+(?:\.\d+)?) ?(?:kgs?\b|k\.g|kilos?\b)|\b(one|two|three|four|five|a) (?:kg|kilo)|\b(\d{3,4}) ?(?:gms?|grams?|g)\b/g; let m;
  while ((m = r.exec(t))) { const n = m[1] ? +m[1] + 0.5 : m[2] ? +m[2] : m[3] ? WORDN[m[3]] : m[4] ? +m[4] / 1000 : 0.5; if (n > 0 && n <= 50) out.push(n); }
  return out;
}
function findTimes(text) { const out = [], r = /\b(\d{1,2})(?:[:.](\d{2}))? ?([ap])\.?m\b/gi; let m; while ((m = r.exec(text))) { const h = +m[1], mi = +(m[2] || 0); if (h >= 1 && h <= 12 && mi < 60) out.push(pad(h % 12 + (/p/i.test(m[3]) ? 12 : 0)) + ':' + pad(mi)); } return out; }
function findPrices(text) {
  const out = []; for (const part of text.split(/[\n;]|\. /)) { if (/advance|paid|received|balance|per kg|\/ ?kg/i.test(part)) continue; let m; const r = /(?:₹|\brs\.?|\binr) ?(\d[\d,]*)|\b(\d[\d,]*) ?(?:\/-|rs\b|rupees)|\b(?:total|price|cost|amount)\b[^\d\n]{0,12}(\d[\d,]*)/gi; while ((m = r.exec(part))) { const n = +(m[1] || m[2] || m[3]).replace(/,/g, ''); if (n >= 50 && n <= 200000) out.push(n); } }
  return out;
}
/* works out the order. Anything unsure is left empty so the form asks for it. */
function readOrder(text, chatName) {
  const all = readChat(text), S = DB.settings, low = x => String(x || '').trim().toLowerCase(), mine = w => ['you', low(S.owner), low(S.shop)].filter(Boolean).includes(low(w));
  const lastDay = all.map(m => m.day).sort().pop() || today(), msgs = all.filter(m => m.day >= addDays(lastDay, -7));
  const names = [...new Set(msgs.map(m => m.who).filter(Boolean))], others = names.filter(n => !mine(n));
  let who = chatName && names.find(n => low(n) === low(chatName)) || (others.length === 1 ? others[0] : '');
  const known = !!who, his = known ? msgs.filter(m => m.who === who) : msgs, ours = known ? msgs.filter(m => m.who !== who) : [];
  const gather = (list, f) => list.flatMap(m => f(m.text, m.day)), uniq = a => [...new Set(a)], pick = f => { const a = gather(his, f); return a.length ? a : gather(ours, f); };
  const w = pick(findWeights), d = pick(findDates).filter(x => x >= today()), t = pick(findTimes), p = known ? gather(ours, findPrices) : gather(his, findPrices);
  const flav = uniq([...DB.orders.map(o => o.cake), ...CAKES, ...FLAVOURS].filter(x => x && x.length > 3)).sort((a, b) => b.length - a.length);
  const cakes = pick(x => { const l = ' ' + low(x).replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ', f = flav.find(k => l.includes(' ' + low(k).replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ')); return f ? [f] : []; });
  const joined = his.map(m => m.text).join('\n'), label = who || chatName || '', isNum = /^\+?[\d ()-]{8,}$/.test(label);
  const digits = isNum ? label : ((/(?:\+?91[ -]?)?\b[6-9]\d{4}[ -]?\d{5}\b/.exec(joined) || [''])[0]), name = isNum ? '' : label;
  const kc = DB.customers.filter(c => name && low(c.name) === low(name));
  const ad = his.map(m => { const x = /\baddress\b(?: is)? ?[:-]? ?([\s\S]{6,})/i.exec(m.text) || /\bdeliver(?:y|ed)? (?:to|at) (?!\d{1,2}(?:[:.]\d{2})? ?[ap]m)([^\n]{6,})/i.exec(m.text) || (/\b[1-9]\d{5}\b|yashone/i.test(m.text) ? [0, m.text] : null); return x && x[1].replace(/\s+/g, ' ').trim(); }).filter(Boolean).pop() || '';
  const mm = his.map(m => (/(?:\bwrite|message on (?:the )?cake|cake message|name on (?:the )?cake|text on (?:the )?cake)(?: is| as)? ?[:-]? ?["“']?([^"”\n]{2,80})/i.exec(m.text) || [])[1]).filter(Boolean).pop() || '';
  const tags = [[/egg ?less|without egg|no egg/i, 'Eggless'], [/sugar ?free|no sugar/i, 'Sugar free'], [/no nuts|nut allergy|without nuts/i, 'No nuts']].filter(x => x[0].test(joined)).map(x => x[1]);
  const theme = (/[^\n.,]{0,40}\b(?:theme|design|shape)\b[^\n.,]{0,40}/i.exec(joined) || [''])[0].trim(), last = a => a.length ? a[a.length - 1] : '';
  const confirmed = known && his.some(m => /\b(confirm(?:ed)?|book it|go ahead|finali[sz]e)\b/i.test(m.text) && !/\?|\b(not|don'?t|cancel|will confirm|later)\b/i.test(m.text));
  const pre = { name: name.slice(0, 60), phone: digits.replace(/[^\d+]/g, '') || (kc.length === 1 ? kc[0].phone : ''), cake: last(cakes), weight: last(w), price: last(p), delivery: last(d), time: last(t), address: ad.slice(0, 160), msg: mm.trim().slice(0, 80), details: [...tags, theme].filter(Boolean).join(', '), notes: /pick ?up/i.test(joined) ? 'Customer will pick up' : '', src: 'WhatsApp' };
  const many = []; if (uniq(w).length > 1) many.push('weights (' + uniq(w).map(x => x + ' kg').join(', ') + ')'); if (uniq(d).length > 1) many.push('dates (' + uniq(d).map(fdate).join(', ') + ')'); if (uniq(p).length > 1) many.push('prices (' + uniq(p).map(inr).join(', ') + ')'); if (uniq(t).length > 1) many.push('times (' + uniq(t).map(ftime).join(', ') + ')'); if (uniq(cakes).length > 1) many.push('cakes (' + uniq(cakes).join(', ') + ')');
  const same = DB.orders.find(o => live(o) && pre.delivery && o.delivery === pre.delivery && ((pre.phone && waNum(cust(o.custId).phone) === waNum(pre.phone)) || (name && low(cust(o.custId).name) === low(name))));
  return { pre, many, confirmed, same, msgs, who, any: msgs.some(m => m.text.trim()) };
}

/* reads a WhatsApp .zip export without any library: only the chat text and the pictures */
async function readZip(blob, want = /\.(txt|jpe?g|png|webp)$/i) {
  const v = new DataView(await blob.arrayBuffer()), out = []; let e = v.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('zip');
  let p = v.getUint32(e + 16, true); const n = v.getUint16(e + 10, true);
  for (let i = 0; i < n && v.getUint32(p, true) === 0x02014b50; i++) {
    const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), full = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(new Uint8Array(v.buffer, p + 46, nl)).split('/').pop();
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); if (full > 25e6 || !want.test(name)) continue;
    out.push({ name, get: async () => { const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), part = new Blob([new Uint8Array(v.buffer, s, size)]); return how === 0 ? part : new Response(part.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob(); } });
  }
  return out;
}
const SHARE = 'bka-share', emptyImp = () => ({ text: '', chat: '', photos: [], batches: 0, seen: [], bad: 0, confirmed: false });
async function takeFiles(files) {
  const I = ui.imp = ui.imp || emptyImp(); let list = [];
  for (const f of files) { if (/\.zip$/i.test(f.name) || /zip/.test(f.type)) { try { list.push(...await readZip(f)); } catch (e) { I.bad++; } } else list.push({ name: f.name, get: async () => f }); }
  const texts = list.filter(f => /\.txt$/i.test(f.name)), pics = list.filter(f => /\.(jpe?g|png|webp|heic|gif)$/i.test(f.name) || !/\.\w{2,4}$/.test(f.name)); let used = pics;
  for (const f of texts) { const t = await (await f.get()).text(), n = /^WhatsApp Chat (?:with|-) (.+?)(?: \(\d+\))?\.txt$/i.exec(f.name); if (n) I.chat = n[1].trim(); I.text = (I.text ? I.text + '\n' : '') + t.slice(-200000); }
  if (texts.length && pics.length) { const r = readOrder(I.text, I.chat); used = r.msgs.filter(m => !r.who || m.who === r.who).flatMap(m => pics.filter(f => m.text.includes(f.name))); }
  for (const f of used.slice(-6)) { try { const b = await shrink(await f.get(), 1000, 0.8); if (b) I.photos.push({ b, u: URL.createObjectURL(b) }); } catch (e) { I.bad++; } }
}
/* brings in whatever the phone's Share menu left for us */
async function loadShare() {
  if (!('caches' in window) || ui.impBusy) return; ui.impBusy = true;
  try {
    const c = await caches.open(SHARE), I = ui.imp = ui.imp || emptyImp(), files = [], times = new Set();
    for (const k of await c.keys()) {
      const q = new URL(k.url).searchParams, t = +q.get('t'), n = q.get('n'); if (Date.now() - t > 864e5) { await c.delete(k); continue; }
      if (I.seen.includes(k.url)) continue; I.seen.push(k.url); times.add(t); const r = await c.match(k);
      if (n) { const b = await r.blob(); files.push(new File([b], n, { type: b.type })); } else I.text = (I.text ? I.text + '\n' : '') + await r.text();
    }
    if (!times.size) return; I.batches += times.size; await takeFiles(files);
    if (ui.route !== 'import') return; render(true); if (I.text.trim()) importFill();
  } catch (e) { toast('Could not read what was shared. Paste the message instead.'); } finally { ui.impBusy = false; }
}
async function clearShare() { if (ui.imp) ui.imp.photos.forEach(p => URL.revokeObjectURL(p.u)); ui.imp = null; try { await caches.delete(SHARE); } catch (e) { /* nothing kept */ } }
function pageImport(id) {
  const I = ui.imp || emptyImp();
  const html = `${id === 'failed' ? '<div class="banner">That share did not come through. Please paste the message or add the photo here.</div>' : ''}${I.batches > 1 ? '<div class="banner">This includes things you shared earlier. Remove anything that is not for this order.</div>' : ''}${I.bad ? `<div class="banner">${I.bad} file${I.bad > 1 ? 's' : ''} could not be read.</div>` : ''}
  <div class="card"><h3>📷 Customer's photos</h3>${I.photos.map((p, i) => `<div class="refitem"><img class="photo" alt="Shared photo ${i + 1}" src="${p.u}"><button class="btn red sm" data-act="impdel" data-k="${i}">Remove photo</button></div>`).join('') || '<div class="empty">No photo yet.</div>'}
    <label>Add photos</label><input type="file" id="impPhotos" accept="image/*" multiple></div>
  <div class="card"><h3>💬 Customer's messages</h3><p class="note">In WhatsApp, press and hold the messages, tap Copy, then paste here.</p>
    <textarea id="impText" rows="7" maxlength="200000" aria-label="Customer's messages">${esc(I.text)}</textarea>
    <div class="btns one"><button class="btn sec" data-act="imppaste">📋 Paste</button></div></div>
  <div class="btns"><button class="btn" data-act="impfill">Fill the order</button><button class="btn sec" data-act="impclear">Start over</button></div>
  <div class="card"><h3>Quicker: share from WhatsApp</h3><p class="note"><b>Photo:</b> open it in the chat, tap Share, choose Bakers App.<br><b>Whole chat:</b> ⋮ › More › Export chat › Include media, choose Bakers App. Only the last 7 days of the chat are used.<br>Everything is read on this phone and nothing is uploaded.</p></div>`;
  return { t: 'Order from WhatsApp', back: 'orders', html };
}
function importFill() {
  const I = ui.imp = ui.imp || emptyImp(), r = readOrder(I.text, I.chat), p = r.pre; I.confirmed = r.confirmed; I.said = r.msgs.filter(m => !r.who || m.who === r.who).map(m => m.text.replace(/\S+\.(?:jpe?g|png|webp) \(file attached\)|<attached: [^>]+>|<Media omitted>/gi, '').trim()).filter(Boolean).join('\n').slice(-400);
  const miss = [['name', 'customer name'], ['cake', 'cake'], ['weight', 'weight'], ['price', 'price'], ['delivery', 'delivery date'], ['time', 'time']].filter(x => !p[x[0]]).map(x => x[1]);
  orderSheet(null, p, `<div class="banner"><b>Please check everything before you save.</b>${p.delivery ? `<br>Delivery: <b>${esc(longDate(p.delivery))}</b>` : ''}${miss.length ? `<br>Not found: ${esc(miss.join(', '))}` : ''}${r.many.length ? `<br>More than one found, the last is used: ${esc(r.many.join('; '))}` : ''}${r.same ? `<br>⚠️ This customer already has an order for this date (${esc(r.same.cake)}).` : ''}${r.any ? `<br>${r.confirmed ? '✓ The customer wrote that they confirm.' : 'No clear confirmation from the customer, so it is saved as “new”.'}` : ''}${I.photos.length ? `<br>📷 ${Math.min(6, I.photos.length)} photo${I.photos.length > 1 ? 's' : ''} will be added.` : ''}</div>${hasFeedback(I) ? '<div class="btns one"><button class="btn sec" type="button" data-act="impfb">⭐ This is feedback, not an order</button></div>' : ''}`, true);
}
/* after the order is safely saved, its photos are added */
async function finishOrder(o, picks, imp) {
  const I = imp ? ui.imp : null, said = I ? I.said || '' : o.details; if (I) ui.imp = null;
  const list = [...(I ? I.photos.map(p => async () => p.b) : []), ...picks.map(f => () => shrink(f, 1000, 0.8))].slice(0, 6); let n = 0;
  for (const get of list) { try { const b = await get(); if (!b) throw new Error('photo'); const id = uid(); await pput(id, b); (o.refs = o.refs || []).push({ id, ins: n ? '' : said }); n++; } catch (e) { /* counted below */ } }
  if (n) save(); if (I) { I.photos.forEach(p => URL.revokeObjectURL(p.u)); await clearShare(); } location.hash = '#/order/' + o.id; if (ui.route === 'order' && ui.id === o.id) render(true);
  toast(n < list.length ? `Order saved, but ${list.length - n} photo${list.length - n > 1 ? 's' : ''} could not be added` : n ? `Order saved with ${n} photo${n > 1 ? 's' : ''}` : 'Order saved', n < list.length);
}
acts.impfill = importFill;
acts.impdel = d => { const p = ui.imp && ui.imp.photos.splice(+d.k, 1)[0]; if (p) URL.revokeObjectURL(p.u); render(true); };
acts.impclear = async () => { await clearShare(); render(); };
acts.imppaste = async () => { try { const t = await navigator.clipboard.readText(); if (!t.trim()) return toast('Nothing copied yet'); const I = ui.imp = ui.imp || emptyImp(); I.text = t.slice(0, 200000); I.chat = ''; render(true); importFill(); } catch (e) { toast('Press and hold in the box, then tap Paste'); } };


/* ---------- order numbers: 2026-DEC-0001, by the month the order was booked ----------
   A number never changes once given and is not used again after a delete. Demo orders get none. */
function numberOrders() {
  const l = DB.orders.filter(o => !o.no && !o.d); if (!l.length) return;
  const n = DB.settings.nos = { ...DB.settings.nos };
  DB.orders.forEach(o => { const m = /^(\d{4}-[A-Z]{3})-(\d{4,})$/.exec(o.no || ''); if (m && +m[2] > (n[m[1]] || 0)) n[m[1]] = +m[2]; });
  l.sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach(o => {
    const d = /^\d{4}-(0[1-9]|1[0-2])/.test(o.date || '') ? o.date : today(), k = d.slice(0, 4) + '-' + MONTH_NAMES[+d.slice(5, 7) - 1].slice(0, 3).toUpperCase();
    n[k] = (n[k] || 0) + 1; o.no = k + '-' + String(n[k]).padStart(4, '0');
  });
}

/* ---------- many past orders at once: an Excel or CSV file, or rows pasted from a sheet, read on this phone ---------- */
const BULK_MAX = 5000, BULK_COLS = [
  ['name', 'Customer name', /^(customer|customer ?name|name|client|client ?name)$/], ['phone', 'Phone', /^(phone|phone ?(no|number)|mobile|mobile ?(no|number)|contact|contact ?(no|number)|whatsapp|whatsapp ?(no|number))$/],
  ['cake', 'Cake', /^(cake|cake ?(name|type)|flavou?r|item|product)$/], ['weight', 'Weight (kg)', /^(weight|kg|kgs|size|weight ?(in )?kgs?)$/], ['price', 'Price', /^(price|amount|total|total ?(price|amount)|bill|bill ?amount|rate|cost)$/],
  ['paid', 'Paid', /^(paid|paid ?amount|amount ?paid|received|amount ?received|payment|advance)$/], ['method', 'Paid by', /^(paid ?by|method|payment ?(method|mode)|mode)$/],
  ['delivery', 'Delivery date', /^(delivery|delivery ?date|delivered|delivered ?on)$/], ['time', 'Time', /^(time|delivery ?time)$/], ['date', 'Booked on', /^(booked|booked ?on|booking ?date|order ?date|ordered ?on|date)$/],
  ['address', 'Address', /^(address|delivery ?address)$/], ['msg', 'Message on cake', /^(message|message ?on ?cake|cake ?message)$/], ['details', 'Details', /^(details|design|description)$/], ['notes', 'Notes', /^(notes?|remarks?|comments?)$/], ['status', 'Status', /^(status|order ?status)$/], ['own', 'My rating', /^((my|cake|star) ?)?(rating|ratings|stars)$/]];
function readTable(text) {
  const t = String(text || '').replace(/^\ufeff/, ''), first = t.split(/\r?\n/).find(x => x.trim()) || '', sep = ['\t', ';', ','].find(c => first.includes(c)) || ',', rows = [];
  let row = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const h = t[i];
    if (q) { if (h !== '"') c += h; else if (t[i + 1] === '"') { c += '"'; i++; } else q = false; }
    else if (h === '"' && !c.trim()) { q = true; c = ''; } else if (h === sep) { row.push(c); c = ''; }
    else if (h === '\n' || h === '\r') { if (h === '\r' && t[i + 1] === '\n') i++; row.push(c); rows.push(row); row = []; c = ''; } else c += h;
  }
  if (c || row.length) { row.push(c); rows.push(row); }
  return rows;
}
async function readXlsx(blob) {
  const z = await readZip(blob, /^(sheet\d+|sharedStrings|workbook)\.xml$|^workbook\.xml\.rels$/i), xml = async f => new DOMParser().parseFromString(await (await f.get()).text(), 'application/xml'), tags = (n, t) => [...n.getElementsByTagNameNS('*', t)];
  const words = n => tags(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  const sf = z.find(f => /shared/i.test(f.name)), shared = sf ? tags(await xml(sf), 'si').map(words) : [];
  /* every visible sheet, in the order Excel shows them, for example one for each year */
  const files = z.filter(f => /^sheet/i.test(f.name)).sort((a, b) => parseInt(a.name.slice(5), 10) - parseInt(b.name.slice(5), 10)), wb = z.find(f => /^workbook\.xml$/i.test(f.name)), rl = z.find(f => /rels$/i.test(f.name)); if (!files.length) throw new Error('sheet');
  let list = files.map((f, i) => ({ name: 'Sheet ' + (i + 1), f }));
  if (wb && rl) { const to = new Map(tags(await xml(rl), 'Relationship').map(r => [r.getAttribute('Id'), String(r.getAttribute('Target')).split('/').pop()])), named = tags(await xml(wb), 'sheet').filter(x => !/hidden/i.test(x.getAttribute('state') || '')).map(x => ({ name: x.getAttribute('name') || '', f: files.find(f => f.name === to.get(([...x.attributes].find(a => a.localName === 'id' && a.name !== 'id') || {}).value)) })).filter(x => x.f); if (named.length) list = named; }
  const out = []; for (const x of list) out.push({ name: x.name, rows: sheetRows(await xml(x.f)) }); return out;
  function sheetRows(doc) {
  const rows = [];
  tags(doc, 'row').forEach((r, k) => {
    const out = [];
    tags(r, 'c').forEach((c, j) => { const L = (c.getAttribute('r') || '').replace(/\d/g, ''), at = L ? [...L].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1 : j, v = tags(c, 'v')[0], ty = c.getAttribute('t'); if (at < 100) out[at] = ty === 's' ? shared[+(v && v.textContent)] || '' : ty === 'inlineStr' ? words(c) : v ? v.textContent : ''; });
    rows[Math.min(100000, (parseInt(r.getAttribute('r'), 10) || k + 1) - 1)] = Array.from(out, x => x || '');
  });
  return Array.from(rows, r => r || []);
  }
}
/* day first, as written in India; an Excel day number also works */
function bulkDate(s) {
  s = String(s || '').trim(); let m; const yr = y => +y < 100 ? 2000 + +y : +y;
  let d = '';
  if (/^\d{5}(\.\d+)?$/.test(s)) { const x = new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 864e5); d = x.toISOString().slice(0, 10); }
  else if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(s))) d = realDate(+m[1], +m[2], +m[3]);
  else if ((m = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})(?: .*)?$/.exec(s))) d = realDate(yr(m[3]), +m[2], +m[1]);
  else if ((m = /^(\d{1,2})(?:st|nd|rd|th)?[-/ ]?([a-z]{3,9})[-/ ,]*(\d{4}|\d{2})$/i.exec(s))) { const k = MON3.indexOf(m[2].slice(0, 3).toLowerCase()); if (k >= 0) d = realDate(yr(m[3]), k + 1, +m[1]); }
  return d >= '2000-01-01' && d < '2100' ? d : '';
}
function bulkTime(s) {
  s = String(s || '').trim(); let m;
  if (/^0?\.\d+$/.test(s)) { const n = Math.round(+s * 1440) % 1440; return pad(Math.floor(n / 60)) + ':' + pad(n % 60); }
  if ((m = /^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})? ?([ap])\.?m\.?$/i.exec(s)) && +m[1] >= 1 && +m[1] <= 12 && +(m[2] || 0) < 60) return pad(+m[1] % 12 + (/p/i.test(m[3]) ? 12 : 0)) + ':' + (m[2] || '00');
  if ((m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(s)) && +m[1] < 24 && +m[2] < 60) return pad(+m[1]) + ':' + m[2];
  return '';
}
const bulkMoney = s => { const t = String(s || '').replace(/₹|rs\.?|inr|\/-|,|\s/gi, ''); return t && /^\d+(\.\d+)?$/.test(t) ? Math.round(+t) : NaN; };
const bulkKey = (who, cake, day, kg) => [String(who).toLowerCase().trim(), String(cake).toLowerCase().trim(), day, num(kg)].join('|');
/* rows -> { good: [order drafts], bad: [[row number, why]], same, notes } ; nothing is saved here */
function readBulk(sheets, fullPaid) {
  const low = s => String(s || '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim(), R = { good: [], bad: [], same: 0, noKg: 0, noPhone: 0, assumed: 0, own: 0, unknown: [], err: '', used: [], unused: [] }, many = sheets.length > 1;
  const have = new Map(); DB.orders.filter(live).forEach(o => { const c = cust(o.custId), k = bulkKey(c.name, o.cake, o.delivery, o.weight); have.set(k, (have.get(k) || 0) + 1); });
  for (const { name: tab, rows } of sheets) {
  const n0 = R.good.length;
  const hi = rows.findIndex(r => { const h = r.map(low); return BULK_COLS.filter(c => h.some(x => c[2].test(x))).length >= 3; });
  if (hi < 0) { if (many) { if (rows.length) R.unused.push(tab); continue; } R.err = 'I could not find the column names. The first row needs names such as Customer name, Cake, Price and Delivery date.'; return R; }
  const at = {}, taken = new Set(), heads = rows[hi].map(low); BULK_COLS.forEach(([k, , re]) => { const i = heads.findIndex((h, j) => !taken.has(j) && re.test(h)); if (i >= 0) { at[k] = i; taken.add(i); } });
  if (!('delivery' in at) && 'date' in at) { at.delivery = at.date; delete at.date; } /* only one date in the sheet: it is the delivery date */
  const miss = BULK_COLS.filter(c => ['name', 'cake', 'price', 'delivery'].includes(c[0]) && !(c[0] in at)).map(c => c[1]); if (miss.length) { const t = 'These columns are missing: ' + miss.join(', ') + '.'; if (many) { R.bad.push([tab, t]); continue; } R.err = t; return R; }
  R.unknown = [...new Set([...R.unknown, ...rows[hi].filter((h, j) => String(h).trim() && !taken.has(j)).map(h => String(h).trim().slice(0, 30))])];
  for (let i = hi + 1; i < rows.length; i++) {
    const x = (k, n) => k in at ? String(rows[i][at[k]] ?? '').trim().slice(0, n) : '', bad = w => R.bad.push([(many ? tab + ', row ' : 'Row ') + (i + 1), w]);
    if (!rows[i].some(c => String(c ?? '').trim()) || /^example\b/i.test(x('name', 60))) continue;
    const name = x('name', 60), cake = x('cake', 60), delivery = bulkDate(x('delivery', 40)), price = bulkMoney(x('price', 30)), kg = x('weight', 20), g = /^\d+ ?(?:g|gm|gms|grams?)$/i.test(kg), weight = kg ? parseFloat(kg) / (g ? 1000 : 1) : 1;
    if (!name) { bad('no customer name'); continue; } if (!cake) { bad('no cake'); continue; }
    if (!delivery) { bad(x('delivery', 40) ? 'date not understood: ' + x('delivery', 40) : 'no delivery date'); continue; }
    if (!Number.isFinite(price)) { bad(x('price', 30) ? 'price not understood: ' + x('price', 30) : 'no price'); continue; }
    if (!(weight > 0 && weight <= 100)) { bad('weight not understood: ' + kg); continue; }
    const booked = x('date', 40), date = booked ? bulkDate(booked) : delivery < today() ? delivery : today(); if (!date) { bad('booked date not understood: ' + booked); continue; }
    const past = delivery < today(), ps = x('paid', 30), st = x('status', 20).toLowerCase(), status = STATUS.includes(st) ? st : /^cancel/.test(st) ? 'cancelled' : past ? 'delivered' : 'confirmed';
    let got = /^(yes|y|paid|full|fully paid|done)$/i.test(ps) ? price : /^(no|n|unpaid|not paid|pending|due|-)$/i.test(ps) ? 0 : ps ? bulkMoney(ps) : NaN;
    if (ps && !Number.isFinite(got)) { bad('paid amount not understood: ' + ps); continue; } if (got > price) { bad('paid is more than the price'); continue; }
    const rt = x('own', 10), own = rt ? (/^[1-5](?:\.0+)?$/.test(rt) ? parseInt(rt, 10) : /^(?:★️?|⭐️?){1,5}$/.test(rt) ? rt.replace(/️/g, '').length : 0) : 0; if (rt && !own) { bad('rating must be 1 to 5: ' + rt); continue; }
    const k = bulkKey(name, cake, delivery, weight); if (have.get(k)) { have.set(k, have.get(k) - 1); R.same++; continue; }
    if (!ps) { got = past && fullPaid && status !== 'cancelled' ? price : 0; if (past && status !== 'cancelled' && price) R.assumed++; } if (!kg) R.noKg++;
    const rawP = x('phone', 25), ph = /e\+/i.test(rawP) ? '' : rawP.replace(/\.0+$/, '').replace(/[^\d+]/g, '').slice(0, 15); if (rawP && ph.replace(/\D/g, '').length < 10) R.noPhone++;
    const mt = x('method', 20), method = /cash/i.test(mt) ? 'Cash' : /bank|neft|imps|transfer/i.test(mt) ? 'Bank' : 'UPI';
    R.good.push({ name, phone: ph.replace(/\D/g, '').length < 10 ? '' : ph, got, method, o: { cake, details: x('details', 900), weight, price, cc: 0, cn: '', dc: 0, date, delivery, time: bulkTime(x('time', 20)), address: x('address', 160), msg: x('msg', 80), notes: x('notes', 500), src: '', status, ...(own ? { own } : {}) } }); if (own) R.own++;
  }
  R.used.push(tab + ': ' + (R.good.length - n0));
  }
  if (many && !R.used.length && !R.bad.length) R.err = 'I could not find the column names in any sheet. The first row needs names such as Customer name, Cake, Price and Delivery date.';
  if (R.good.length > BULK_MAX) { R.err = 'That is ' + R.good.length + ' orders. Please load up to ' + BULK_MAX + ' at a time.'; R.good = []; }
  return R;
}
function pageBulk() {
  const B = ui.bulk, L = DB.settings.lastLoad, left = L ? DB.orders.filter(o => o.load === L.id).length : 0; let out = '';
  if (B) {
    const R = B.res = readBulk(B.rows, B.full !== false), n = R.good.length, d = R.good.map(g => g.o.delivery).sort(), say = (k, t) => k ? `<li>${esc(t)}</li>` : '', s = (k, w) => k + ' ' + w + (k === 1 ? '' : 's');
    const later = R.good.filter(g => g.o.delivery >= today()).length;
    out = `<div class="card remind" id="bulkOut"><h3>${R.err ? 'Please check the file' : s(n, 'order') + ' ready to add'}</h3>${R.err ? `<p class="out">${esc(R.err)}</p>` : `
    ${n ? `<p class="mut">Delivery dates from <b>${esc(longDate(d[0]))}</b> to <b>${esc(longDate(d[d.length - 1]))}</b>. Total ${inr(sum(R.good, g => g.o.price))}, paid ${inr(sum(R.good, g => g.got))}.</p>` : ''}
    <ul class="helpsteps">${say(B.rows.length > 1, 'Orders from each sheet: ' + R.used.join(', ') + (R.unused.length ? '. Not used: ' + R.unused.join(', ') : ''))}${say(R.same, s(R.same, 'row') + ' left out: already in the app')}${say(R.bad.length, s(R.bad.length, 'row') + ' left out: see below')}${say(later, s(later, 'order') + ' for today or later, added as active orders')}${say(R.noKg, s(R.noKg, 'row') + ' had no weight, so 1 kg is used')}${say(R.own, s(R.own, 'order') + ' with your own star rating. These are not counted as customer reviews')}${say(R.noPhone, s(R.noPhone, 'phone number') + ' could not be read and will be left empty')}${say(R.unknown.length, 'Columns not used: ' + R.unknown.join(', '))}</ul>
    ${R.assumed ? `<label class="chk"><input type="checkbox" id="bulkFull"${B.full !== false ? ' checked' : ''}> ${s(R.assumed, 'past order')} with no paid amount: count as fully paid</label>` : ''}
    ${R.good.slice(0, 5).map(g => `<div class="item"><div><b>${esc(g.name)}</b><small>${esc(g.o.cake)} · ${g.o.weight} kg · ${esc(longDate(g.o.delivery))}</small></div><div class="r">${pill(g.o.status)}<small>${inr(g.o.price)}</small></div></div>`).join('')}${n > 5 ? `<div class="note">and ${n - 5} more</div>` : ''}
    ${R.bad.length ? `<h3>Rows left out</h3>${R.bad.slice(0, 20).map(b => `<div class="note">${esc(b[0])}: ${esc(b[1])}</div>`).join('')}${R.bad.length > 20 ? `<div class="note">and ${R.bad.length - 20} more</div>` : ''}` : ''}`}
    <div class="btns${n ? '' : ' one'}">${n ? `<button class="btn" data-act="bulkadd">Add ${s(n, 'order')}</button>` : ''}<button class="btn sec" data-act="bulkclear">Start over</button></div></div>`;
  }
  const html = `${out}<div class="card"><h3>📥 Load many past orders</h3><p class="note">Choose an Excel (.xlsx) or CSV file. The first row must have the column names. A file with several sheets, such as one for each year, is read in full. <b>Customer name, Cake, Price</b> and <b>Delivery date</b> are needed. Dates are read as day/month/year. The file is read on this phone and nothing is uploaded.</p>
    <label>Choose your file</label><input type="file" id="bulkFile" accept=".xlsx,.csv,.tsv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
    <div class="btns one"><button class="btn sec" data-act="bulktpl">Get a blank sheet to fill in</button></div></div>
  <div class="card"><h3>Or paste rows</h3><p class="note">Copy the rows from Excel or Google Sheets, with the column names, and paste them here.</p><textarea id="bulkText" rows="5" aria-label="Rows to load"></textarea><div class="btns one"><button class="btn sec" data-act="bulkread">Check these rows</button></div></div>
  ${left ? `<div class="card"><h3>Last load</h3><p class="note">${left} order${left === 1 ? '' : 's'} added on ${esc(fdate(L.day))}.</p><div class="btns one"><button class="btn red" data-act="bulkundo">Undo this load</button></div></div>` : ''}`;
  return { t: 'Past orders', back: 'tools', html };
}
const showBulk = rows => { ui.bulk = { rows }; render(); };
async function bulkFile(f) {
  try {
    if (f.size > 10e6) return toast('That file is too big. Please split it.');
    if (/\.xls$/i.test(f.name)) return toast('Please save it in Excel as .xlsx or CSV first');
    const head = new Uint8Array(await f.slice(0, 2).arrayBuffer()), rows = head[0] === 0x50 && head[1] === 0x4b ? await readXlsx(f) : [{ name: '', rows: readTable(await f.text()) }]; if (ui.route === 'bulk') showBulk(rows);
  } catch (e) { toast('Could not read that file. Try saving it as CSV.'); }
}
acts.bulkread = () => { const t = $('#bulkText').value; if (!t.trim()) return toast('Paste your rows first'); showBulk([{ name: '', rows: readTable(t) }]); };
acts.bulkclear = () => { ui.bulk = null; render(); };
acts.bulktpl = () => download('bakers-app-past-orders.csv', new Blob(['\ufeff' + BULK_COLS.map(c => c[1]).join(',') + '\r\nEXAMPLE (this row is skipped),9000000000,Chocolate Truffle,1,900,900,UPI,25/12/2026,17:00,20/12/2026,,Happy Birthday,,,delivered,5\r\n'], { type: 'text/csv' }));
acts.bulkadd = () => {
  const R = ui.bulk && ui.bulk.res; if (!R || !R.good.length) return; ui.bulk = null; /* a second quick tap finds nothing to add */
  const id = uid(), no = DB.orders.length, nc = DB.customers.length, was = JSON.stringify([DB.settings.nos || null, DB.settings.lastLoad || null]), byPhone = new Map(), byName = new Map(), filled = [];
  const note = c => { if (c.phone && !byPhone.has(waNum(c.phone))) byPhone.set(waNum(c.phone), c); const k = c.name.toLowerCase(); byName.set(k, [...(byName.get(k) || []), c]); }; DB.customers.forEach(note);
  R.good.forEach((g, i) => {
    let c = (g.phone && byPhone.get(waNum(g.phone))) || (byName.get(g.name.toLowerCase()) || []).find(x => !g.phone || !x.phone);
    if (!c) { c = { id: id + 'c' + i, name: g.name, phone: g.phone, address: g.o.address, load: id }; DB.customers.push(c); note(c); } else if (g.phone && !c.phone) { c.phone = g.phone; filled.push(c); byPhone.set(waNum(g.phone), c); }
    const day = g.o.delivery < today() ? g.o.delivery : today();
    DB.orders.push({ id: id + 'o' + i, custId: c.id, ...g.o, load: id, pay: g.got > 0 ? [{ id: id + 'p' + i, date: day, amt: g.got, method: g.method }] : [] });
  });
  DB.settings.lastLoad = { id, day: today() };
  if (!save()) { DB.orders.length = no; DB.customers.length = nc; filled.forEach(c => { c.phone = ''; }); const [a, b] = JSON.parse(was); DB.settings.nos = a || {}; if (b) DB.settings.lastLoad = b; else delete DB.settings.lastLoad; render(); return toast('Nothing was added: this phone has no room for so many orders. Try fewer at a time.', 1); }
  ui.ofilter = 'all'; ui.olimit = 100; location.hash = '#/orders'; toast(R.good.length + ' order' + (R.good.length === 1 ? '' : 's') + ' added');
};
acts.bulkundo = () => { const L = DB.settings.lastLoad; if (L) confirmSheet('Remove the ' + DB.orders.filter(o => o.load === L.id).length + ' orders from the last load, with any changes, payments and photos you added to them?', 'bulkundo2'); };
acts.bulkundo2 = () => {
  const L = DB.settings.lastLoad; if (!L) return; const gone = DB.orders.filter(o => o.load === L.id), ids = new Set(gone.map(o => o.id)), months = new Set(gone.map(o => String(o.no).slice(0, 8)));
  pdel(gone.flatMap(orderPhotoIds)); DB.orders = DB.orders.filter(o => !ids.has(o.id)); DB.invoices = DB.invoices.filter(i => !ids.has(i.orderId));
  const used = new Set([...DB.orders.map(o => o.custId), ...DB.notes.map(n => n.custId)]); DB.customers = DB.customers.filter(c => c.load !== L.id || used.has(c.id));
  months.forEach(k => { DB.settings.nos[k] = Math.max(0, ...DB.orders.filter(o => String(o.no).startsWith(k + '-')).map(o => +o.no.slice(9) || 0)); });
  delete DB.settings.lastLoad; save(); closeSheet(); render(); toast(gone.length + ' orders removed');
};

/* ---------- three ratings on every order, and feedback read from a WhatsApp chat that is shared or pasted ----------
   The app only suggests stars; the owner checks them. Low ratings are kept as they are and stay private. */
const CATS = [['taste', 'Taste', 'Cake taste'], ['look', 'Presentation', 'Cake presentation'], ['maker', 'Creator', 'Cake creator']];
const catsOf = v => CATS.filter(c => v && v[c[0]]);
const rates = v => !v ? '' : `<div class="rates">${(catsOf(v).length ? catsOf(v).map(c => [c[1], v[c[0]]]) : [['Overall', v.stars]]).map(([l, n]) => `<small>${l} <b>${n}★</b></small>`).join('')}</div>`;
/* the owner's own stars for an old order: never counted or posted as a customer review */
const corner = o => o.review ? rates(o.review) : o.own ? `<div class="rates"><small>My rating</small>${CATS.map(c => `<small>${c[1]} <b>${o.own}★</b></small>`).join('')}</div>` : '';
const starRow = (name, label, val) => `<fieldset class="rate"><legend>${label}</legend>${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="${name}" value="${n}" aria-label="${n} star${n > 1 ? 's' : ''}"${val === n ? ' checked' : ''}>★</label>`).join('')}</fieldset>`;
const askText = o => `Hi ${cust(o.custId).name}, thank you for ordering the ${o.cake} from ${DB.settings.shop}! We would love your feedback. Please give 1 to 5 stars for:\n1. Cake taste\n2. Cake presentation\n3. Cake creator\nand a line about the cake.`;
const askUrl = o => `https://wa.me/${esc(waNum(cust(o.custId).phone))}?text=${encodeURIComponent(askText(o))}`;
const NICE = /\b(good|nice|tasty|achh?a|acch?a|chh?an|bad[hi]+ya|sundar|enjoyed|liked)\b|अच्छ|छान|👍|👌/, TOP = /\b((?:very|so|too|really|bahut|bohot|khup|khoop|ekdam) (?:good|nice|tasty|yummy|soft|fresh|beautiful|achh?a|acch?a|chh?an|bad[hi]+ya|mast|sundar)|best|excellent|awesome|amazing|superb?|outstanding|fantastic|wonderful|great|delicious|yumm+y*|loved?|perfect|wow+|mast|zabardast|lajawab|beautiful|mind ?blowing)\b|बहुत (?:अच्छ|बढ़िया|स्वादिष्ट)|खूप (?:छान|मस्त|सुंदर)|मस्त|😍|🥰|🤩|😋|❤/;
const WORST = /\b(worst|horrible|pathetic|terrible|disgusting|(?:very|so|bahut|khup) (?:bad|kharab|bekar|poor))\b|बहुत खराब/, POOR = /\b(bad|stale|dry|melted|broken|damaged|disappoint\w*|kharaa?b|bekar|vait|too sweet|refund|poor|smell(?:s|ed|ing|y)?|spoil\w*|undercooked|(?:came|was|were|delivered|delivery|arrived|very|so|too) late|complain\w*)\b|खराब|वाईट|👎|😞|😡/, MID = /\b(ok|okay|okay ?ish|average|theek|thik|so ?so|fine)\b|ठीक/;
const NOT = /\b(?:not|wasn'?t|isn'?t|didn'?t|don'?t|never|nahi+n?)\b[^.!?,\n]{0,14}\b(?:good|nice|tasty|fresh|happy|great|liked?|soft|best|achh?a|acch?a|satisf\w+)\b|\b(?:achh?a|acch?a|chh?an|good|tasty) (?:nahi+n?|navhta|nahi hota)\b/g;
/* words -> 1 to 5 stars, or 0 when it says nothing about how the cake was */
function feel(s) {
  const t = String(s || '').toLowerCase().replace(/’/g, "'").replace(/good (?:morning|night|evening|afternoon|day)|best (?:friends?|wishes|regards|of luck)|no complain\w*|(?:love|lots of love) (?:from|to)\b/g, ' ').replace(/\bnot (?:that |so )?bad\b/g, ' okay '), neg = NOT.test(t); NOT.lastIndex = 0;
  const p = t.replace(NOT, ' '), top = TOP.test(p), ok = top || NICE.test(p);
  if (WORST.test(p)) return ok && NICE.test(p.replace(WORST, ' ')) ? 2 : 1;
  if (neg || POOR.test(p)) return ok ? 3 : 2;
  return MID.test(p) && !top ? 3 : top ? 5 : ok ? 4 : 0;
}
/* stars the customer typed, such as "Taste 5, presentation 4" or "1. 5  2. 4  3. 5" or "4/5" */
function typedStars(s) {
  const three = /^\s*([1-5]) ?[,/ ] ?([1-5]) ?[,/ ] ?([1-5])\s*$/m.exec(String(s || '')); if (three) return Object.fromEntries(CATS.map((c, i) => [c[0], +three[i + 1]]));
  const t = String(s || '').toLowerCase().replace(/\b(\d{1,2}(?:\.\d)?) ?\/ ?10\b/g, (m, a) => +a <= 10 ? String(Math.max(1, +a / 2)) : m).replace(/\b([1-5](?:\.\d)?) ?\/ ?5\b/g, '$1'), n = x => Math.min(5, Math.max(1, Math.floor(+x))), out = {}, N = '([1-5](?:\\.\\d)?)(?![\\d/])';
  [['taste', 'taste|flavou?r'], ['look', 'presentation|looks?|design|decoration'], ['maker', 'creator|baker|service']].forEach(([k, w]) => { const m = new RegExp('\\b(?:' + w + ')\\b[^\\d\\n,;]{0,12}' + N).exec(t); if (m) out[k] = n(m[1]); });
  if (!Object.keys(out).length) { const m = new RegExp('(?:^|\\s)1 ?[.):-] ?' + N + '[^\\d]+2 ?[.):-] ?' + N + '[^\\d]+3 ?[.):-] ?' + N).exec(t); if (m) CATS.forEach((c, i) => { out[c[0]] = n(m[i + 1]); }); }
  if (!Object.keys(out).length) { const m = /\b([1-5](?:\.\d)?) ?(?:stars?|★|⭐)/.exec(t) || /^\s*([1-5](?:\.\d)?)\s*$/m.exec(t), g = /(?:⭐️?|★){1,5}/.exec(t); if (m) out.stars = n(m[1]); else if (g) out.stars = n(g[0].replace(/️/g, '').length); }
  return out;
}
const CATWORD = { taste: /\b(tast\w*|flavou?r|delicious|yumm\w*|sweet|fresh|stale|dry|soft|sponge|cream)\b|स्वाद/i, look: /\b(looks?|looked|looking|design\w*|decorat\w*|presentation|beautiful|colou?rs?|finish\w*)\b/i, maker: /\b(creator|baker|service|you are|you're)\b/i };
function suggest(text) {
  const typed = typedStars(text); if (Object.keys(typed).length) return typed; const got = {};
  String(text).split(/[.!?\n,;]+|\bbut\b|\band\b/i).forEach(p => { const f = feel(p); if (f) CATS.forEach(([k]) => { if (CATWORD[k].test(p)) got[k] = Math.min(got[k] || 5, f); }); });
  const all = feel(text); if (Object.keys(got).length && !(all && all < 3 && Math.min(...Object.values(got)) > all)) return got;
  return all ? { stars: all } : {};
}
const isMine = w => { const S = DB.settings, low = x => String(x || '').trim().toLowerCase(); return ['you', low(S.owner), low(S.shop)].filter(Boolean).includes(low(w)); };
const plainMsg = t => String(t).replace(/\S+\.(?:jpe?g|png|webp|mp4|opus) \(file attached\)|<attached: [^>]+>|<Media omitted>|<This message was edited>/gi, '').trim();
/* whose chat is it, and which delivered orders could it be about */
function readFeedback(text, chat) {
  const low = x => String(x || '').trim().toLowerCase(), his = readChat(text).filter(m => !isMine(m.who)), names = [...new Set(his.map(m => m.who).filter(Boolean))], who = names.find(n => low(n) === low(chat)) || (names.length === 1 ? names[0] : '') || chat || '';
  const msgs = his.filter(m => !m.who || m.who === who || !names.includes(who)).map(m => ({ ...m, text: plainMsg(m.text) })).filter(m => m.text), done = DB.orders.filter(o => o.status === 'delivered');
  const num10 = /^\+?[\d ()-]{8,}$/.test(who) ? waNum(who) : '', first = low(who).split(/\s+/)[0]; let cs = [];
  if (num10) cs = DB.customers.filter(c => c.phone && waNum(c.phone) === num10); else if (who) { cs = DB.customers.filter(c => low(c.name) === low(who)); if (!cs.length && first.length > 2) cs = DB.customers.filter(c => low(c.name).split(/\s+/)[0] === first); }
  const ids = new Set(cs.map(c => c.id)), list = (ids.size ? done.filter(o => ids.has(o.custId)) : done.filter(o => !o.review)).sort((a, b) => b.delivery.localeCompare(a.delivery)).slice(0, ids.size ? 20 : 50);
  return { who, group: names.length > 1 && !names.includes(who), known: ids.size > 0, list, msgs };
}
/* the messages sent after this cake was delivered that say something about it */
function wordsFor(R, o) {
  const next = R.known ? R.list.filter(x => x.custId === o.custId && x.delivery > o.delivery).map(x => x.delivery).sort()[0] : '', end = addDays(o.delivery, 45);
  return R.msgs.filter(m => !m.who || (m.day >= o.delivery && m.day <= end && (!next || m.day < next))).map(m => m.text).filter(t => feel(t) || Object.keys(typedStars(t)).length).join('\n').slice(0, 500);
}
const hasFeedback = I => { const R = readFeedback(I.text, I.chat); return !R.group && R.known && R.list.some(o => wordsFor(R, o)); };
function pageFeedback() {
  const F = ui.fb || { text: '', chat: '' }, R = F.res, wait = DB.orders.filter(o => o.status === 'delivered' && !o.review && cust(o.custId).phone).sort((a, b) => b.delivery.localeCompare(a.delivery)).slice(0, 10);
  const pickList = R ? `<div class="card remind" id="fbOut"><h3>${R.group ? 'This looks like a group chat' : R.known ? 'Which cake is it about?' : 'Which order is this for?'}</h3>${R.group ? '<p class="note">Please paste only one customer’s messages.</p>' : `<p class="note">${R.known ? 'From ' + esc(R.who) + '. ' : R.who ? 'No customer called ' + esc(R.who) + ' was found. ' : ''}Tap the order. You can check the stars before saving.</p>${R.list.map(o => { const t = wordsFor(R, o); return `<div class="item" data-act="fbpick" data-id="${esc(o.id)}"><div><b>${esc(cust(o.custId).name)} · ${esc(o.cake)}</b><small>${fdate(o.delivery)}${o.no ? ' · ' + esc(o.no) : ''}</small>${R.known ? `<div><small>${t ? '“' + esc(t.slice(0, 90)) + (t.length > 90 ? '…' : '') + '”' : 'No feedback found after this delivery'}</small></div>` : ''}</div><div class="r">${rates(o.review)}<span>›</span></div></div>`; }).join('') || '<div class="empty">No delivered orders to rate.</div>'}`}</div>` : '';
  const html = `${pickList}<div class="card"><h3>💬 Feedback from WhatsApp</h3><p class="note">In WhatsApp, press and hold the customer's reply, tap Copy, then paste it here. Or export the chat without media and choose the file. It is read on this phone and nothing is uploaded.</p>
    <textarea id="fbText" rows="5" maxlength="200000" aria-label="Customer's feedback">${esc(F.text.length > 5000 ? '' : F.text)}</textarea>
    <div class="btns"><button class="btn" data-act="fbfind">Find the feedback</button><button class="btn sec" data-act="fbpaste">📋 Paste</button></div>
    <label>Or choose an exported chat</label><input type="file" id="fbFile" accept=".txt,.zip,text/plain,application/zip"></div>
  <div class="card"><h3>Ask for feedback</h3><p class="note">Opens the customer's chat with the question ready. You tap Send.</p>${wait.map(o => `<div class="item plain"><div><b>${esc(cust(o.custId).name)}</b><small>${esc(o.cake)} · ${fdate(o.delivery)}</small></div><a class="btn sec sm" target="_blank" rel="noopener noreferrer" href="${askUrl(o)}">Ask</a></div>`).join('') || '<div class="empty">No one to ask right now.</div>'}</div>`;
  return { t: 'Feedback', back: 'reviews', html };
}
function findFeedback(text, chat) {
  const R = readFeedback(text, chat); if (!R.msgs.length) return toast('No customer messages found there'); ui.fb = { text, chat, res: R };
  if (ui.route === 'feedback') render(); else location.hash = '#/feedback';
}
acts.rmore = () => { ui.rlimit = (ui.rlimit || 50) + 100; render(true); };
acts.fbfind = () => findFeedback($('#fbText').value, '');
acts.fbpaste = async () => { try { const t = await navigator.clipboard.readText(); if (!t.trim()) return toast('Nothing copied yet'); findFeedback(t.slice(0, 200000), ''); } catch (e) { toast('Press and hold in the box, then tap Paste'); } };
acts.fbpick = d => {
  const o = DB.orders.find(x => x.id === d.id), R = ui.fb && ui.fb.res; if (!o || !R) return; const text = wordsFor(R, o), old = o.review || {};
  reviewSheet(o, { ...suggest(text), text: text || old.text || '', imp: old.imp || '', pub: false }, text ? 'Suggested from the message. Please check the stars.' : 'No clear feedback was found, so please tap the stars yourself.');
};
acts.impfb = async () => { const I = ui.imp; if (!I) return; const { text, chat } = I; closeSheet(); await clearShare(); findFeedback(text, chat); };
async function fbFile(f) {
  try { let t = '', name = f.name; if (/\.zip$/i.test(f.name) || /zip/.test(f.type)) { const z = (await readZip(f, /\.txt$/i))[0]; if (!z) throw new Error('txt'); t = await (await z.get()).text(); name = z.name === '_chat.txt' ? f.name.replace(/\.zip$/i, '.txt') : z.name; } else t = await f.text();
    const m = /^WhatsApp Chat (?:with|-) (.+?)(?: \(\d+\))?\.txt$/i.exec(name); findFeedback(t.slice(-200000), m ? m[1].trim() : ''); } catch (e) { toast('Could not read that chat. Paste the message instead.'); }
}

/* ---------- my videos: play all reels from this device one by one, and open the YouTube channel's full list ----------
   No sign-in here. Chosen files are only played, never copied or uploaded, and are forgotten when the app closes. */
function ytList(s) {
  s = String(s || '').trim(); let m;
  if ((m = /[?&]list=([\w-]{10,60})/.exec(s)) || (m = /^((?:PL|UU)[\w-]{10,60})$/.exec(s))) return { list: m[1] };
  if ((m = /(?:^|\/channel\/)(UC[\w-]{22})(?![\w-])/.exec(s))) return { list: 'UU' + m[1].slice(2) };
  if ((m = /(?:^|youtube\.com\/)@([\w.-]{2,40})/.exec(s))) return { handle: m[1] };
  return null;
}
const igName = s => { const m = /(?:instagram\.com\/|^@?)([\w.]{1,30})\/?(?:[?#].*)?$/.exec(String(s || '').trim()); return m ? m[1] : ''; };
const isVideo = f => /^video\//.test(f.type) || /\.(mp4|webm|mov|m4v|mkv)$/i.test(f.name);
const SORTS = { old: ['Oldest first', (a, b) => a.lastModified - b.lastModified], new: ['Newest first', (a, b) => b.lastModified - a.lastModified], name: ['By name', (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })] };
function pageMyVideos() {
  const S = DB.settings, Y = ytList(S.ytch), V = ui.vq, L = ui.ytAll, ig = igName(S.insta);
  const first = L && !L.err && L.items[0], url = first ? 'https://www.youtube.com/watch?v=' + encodeURIComponent(first.id) + '&list=' + encodeURIComponent(L.list) : Y ? (Y.list ? 'https://www.youtube.com/playlist?list=' + encodeURIComponent(Y.list) : 'https://www.youtube.com/@' + encodeURIComponent(Y.handle) + '/videos') : '';
  const html = `<div class="card"><h3>📷 Instagram reels</h3><p class="note">Instagram has no “play all”, so choose the reels saved on this device. They play here one after another. Nothing is uploaded.</p>
    ${V && V.files.length ? `<video id="reel" class="helpvid" controls playsinline></video><p class="mut" id="reelNow" role="status"></p>
    <div class="btns"><button class="btn sec" data-act="reelprev">‹ Previous</button><button class="btn sec" data-act="reelnext">Next ›</button></div>
    <div class="btns one"><button class="btn" data-act="reelall">▶ Play all (${V.files.length})</button></div>
    <label>Order</label><select id="reelSort">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}"${V.sort === k ? ' selected' : ''}>${v[0]}</option>`).join('')}</select>
    <div class="reels">${V.files.map((f, i) => `<button class="item" data-act="reelgo" data-k="${i}"><span>${i + 1}. ${esc(f.name)}</span></button>`).join('')}</div>` : ''}
    <label>Choose videos</label><input type="file" id="reelFiles" accept="video/*" multiple>
    <div class="folder"><label>Or a whole folder</label><input type="file" id="reelFolder" webkitdirectory multiple></div>
    ${ig ? `<div class="btns one"><a class="btn sec" target="_blank" rel="noopener noreferrer" href="https://www.instagram.com/${esc(ig)}/">Open @${esc(ig)} on Instagram</a></div>` : ''}</div>
  <div class="card"><h3>▶️ YouTube</h3>${Y ? `<p class="note">${first ? 'Starts with the first video below and carries on through the list, on YouTube.' : Y.list ? 'Opens all your videos on YouTube. Tap Play all there and they play one after another.' : 'Opens your channel’s videos on YouTube. For a Play all list, paste your channel link with /channel/UC… below, or save a YouTube key in Settings.'}</p>
    <div class="btns one"><a class="btn" target="_blank" rel="noopener noreferrer" href="${esc(url)}">▶ Play all on YouTube</a></div>
    ${S.yt ? '<div class="btns one"><button class="btn sec" data-act="ytall">Show my videos here</button></div>' : ''}
    ${L ? (L.err ? `<p class="out">${esc(L.err)}</p>` : `<div class="note">${L.items.length} videos</div>` + L.items.map(v => `<a class="item ytitem" target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}&amp;list=${encodeURIComponent(L.list)}"><div class="row"><img class="thumb" alt="" src="${esc(v.thumb)}"><div><b>${esc(v.title)}</b><small>${fdate(v.date)}</small></div></div></a>`).join('')) : ''}` : '<div class="empty">Add your channel link below.</div>'}</div>
  <form class="card" data-form="vids"><h3>My accounts</h3><label>YouTube channel link</label><input name="ytch" maxlength="200" placeholder="https://www.youtube.com/channel/UC…" value="${esc(S.ytch || '')}"><label>Instagram name</label><input name="insta" maxlength="100" placeholder="yourshop" value="${esc(S.insta || '')}"><div class="btns one"><button class="btn" type="submit">Save</button></div><div class="note">Only the names are kept, on this device. No password is needed.</div></form>`;
  return { t: 'Instagram & YouTube', back: 'tools', html };
}
function takeReels(files) {
  const list = [...files].filter(isVideo); if (!list.length) return toast('No videos found there');
  const sort = (ui.vq && ui.vq.sort) || 'old'; ui.vq = { files: list.sort(SORTS[sort][1]).slice(0, 1000), sort, i: 0, bad: 0 }; if (ui.route === 'myvideos') { render(); showReel(0, false); }
}
function showReel(i, play) {
  const V = ui.vq, v = $('#reel'); if (!V || !v || !V.files[i]) return; V.i = i; if (V.url) URL.revokeObjectURL(V.url); V.url = URL.createObjectURL(V.files[i]); v.src = V.url;
  $('#reelNow').textContent = (i + 1) + ' of ' + V.files.length + ': ' + V.files[i].name; document.querySelectorAll('.reels .item').forEach((b, k) => { b.classList.toggle('on', k === i); if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  if (play) v.play().catch(() => { /* a file that cannot play is handled by its error event */ });
}
acts.reelall = () => { ui.vq.bad = 0; showReel(0, true); $('#reel').scrollIntoView({ block: 'center' }); };
acts.reelgo = d => { ui.vq.bad = 0; showReel(+d.k, true); $('#reel').scrollIntoView({ block: 'center' }); };
acts.reelnext = () => showReel((ui.vq.i + 1) % ui.vq.files.length, true);
acts.reelprev = () => showReel((ui.vq.i + ui.vq.files.length - 1) % ui.vq.files.length, true);
document.addEventListener('ended', e => { const V = ui.vq; if (e.target.id !== 'reel' || !V) return; V.bad = 0; if (V.i + 1 < V.files.length) showReel(V.i + 1, true); else $('#reelNow').textContent = 'That was the last one. Tap Play all to start again.'; }, true);
document.addEventListener('error', e => { const V = ui.vq; if (e.target.id !== 'reel' || !V) return; const name = V.files[V.i].name; V.bad++; if (V.i + 1 < V.files.length) { toast('Skipped ' + name + ': this browser cannot play it'); showReel(V.i + 1, true); } else $('#reelNow').textContent = 'This browser cannot play ' + name; }, true);
forms.vids = d => { const y = d.ytch.trim(), g = d.insta.trim(); if (y && !ytList(y)) return toast('That is not a YouTube channel link'); if (g && !igName(g)) return toast('That is not an Instagram name'); DB.settings.ytch = y; DB.settings.insta = g; ui.ytAll = null; const kept = save(); keepReel(); if (kept) toast('Saved'); };
/* draws the page again without losing the chosen reel */
const keepReel = () => { render(true); if (ui.vq) showReel(ui.vq.i, false); };
acts.ytall = async () => {
  const S = DB.settings, Y = ytList(S.ytch); if (!Y || !S.yt) return; ui.ytAll = { err: 'Loading…' }; keepReel();
  try {
    const get = async (what, q) => { const r = await fetch('https://www.googleapis.com/youtube/v3/' + what + '?' + new URLSearchParams({ ...q, key: S.yt }), { referrerPolicy: 'no-referrer', credentials: 'omit' }), j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || 'Request failed'); return j; };
    let list = Y.list; if (!list) { const j = await get('channels', { part: 'contentDetails', forHandle: '@' + Y.handle }); if (!(j.items || [])[0]) throw new Error('channel not found'); list = j.items[0].contentDetails.relatedPlaylists.uploads; }
    const items = []; let page = '';
    do { const j = await get('playlistItems', { part: 'snippet', maxResults: 50, playlistId: list, ...(page ? { pageToken: page } : {}) }); (j.items || []).forEach(i => { const s = i.snippet, t = s.thumbnails || {}; if (Object.keys(t).length) items.push({ id: s.resourceId.videoId, title: s.title, date: String(s.publishedAt || '').slice(0, 10), thumb: (t.medium || t.default).url }); }); page = j.nextPageToken; } while (page && items.length < 500);
    ui.ytAll = items.length ? { list, items } : { err: 'No videos on this channel yet.' };
  } catch (e) { ui.ytAll = { err: 'Could not load: ' + e.message }; }
  if (ui.route === 'myvideos') { const v = $('#reel'), busy = v && !v.paused; if (busy) toast('Your YouTube list is ready. Open this page again to see it.'); else keepReel(); }
};

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-go],[data-act]'); if (!t) return;
  if (t.dataset.go) { location.hash = '#/' + t.dataset.go; return; }
  const a = acts[t.dataset.act]; if (a) a(t.dataset, t, e);
});
document.addEventListener('error', e => { if (e.target.id === 'helpVid') { e.target.classList.add('hide'); $('#helpErr').classList.remove('hide'); } }, true);
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target, h = forms[f.dataset.form]; if (h) h(Object.fromEntries(new FormData(f)), f); });
/* Save pressed with something missing in another step: go there and show it */
let badStep = false;
document.addEventListener('invalid', e => {
  const f = e.target.form; if (!f || f.dataset.form !== 'order' || badStep) return; const st = e.target.closest('[data-step]'), fold = e.target.closest('details'), folded = fold && !fold.open; if (folded) fold.open = true;
  if (st.classList.contains('hide') || folded) { badStep = true; if (st.classList.contains('hide')) showStep(+st.dataset.step); setTimeout(() => { badStep = false; if (e.target.isConnected) { badStep = true; e.target.reportValidity(); badStep = false; } }); }
}, true);
/* the keyboard's Enter key goes to the next step, it never saves half an order */
document.addEventListener('keydown', e => { const f = e.target.form; if (e.key === 'Enter' && !e.isComposing && f && f.dataset.form === 'order' && e.target.matches('input') && +f.dataset.at < 3) { e.preventDefault(); goStep(+f.dataset.at + 1); } });
document.addEventListener('input', e => {
  const id = e.target.id;
  const of = e.target.form; if (of && of.dataset.form === 'order') { orderTotal(); if (e.target.name === 'delivery') dayNote(); if (!of.dataset.id && !of.dataset.imp) keepDraft(of); }
  if (id === 'impText') (ui.imp = ui.imp || emptyImp()).text = e.target.value;
  if (id === 'imgQ') $('#imgQv').textContent = e.target.value;
  if (id === 'vS' || id === 'vE') { $('#' + (id === 'vS' ? 'vSv' : 'vEv')).textContent = (+e.target.value).toFixed(1); const v = $('#vid'); if (v && id === 'vS') v.currentTime = +e.target.value; }
});
document.addEventListener('change', async e => {
  const id = e.target.id, f = e.target.files;
  if ((id === 'reelFiles' || id === 'reelFolder') && f.length) { const l = [...f]; e.target.value = ''; takeReels(l); }
  if (id === 'reelSort' && ui.vq) { const V = ui.vq, now = V.files[V.i]; V.sort = e.target.value; V.files.sort(SORTS[V.sort][1]); V.i = V.files.indexOf(now); keepReel(); }
  if (id === 'fbFile' && f[0]) { const one = f[0]; e.target.value = ''; await fbFile(one); }
  if (id === 'bulkFile' && f[0]) { const one = f[0]; await bulkFile(one); e.target.value = ''; }
  if (id === 'bulkFull' && ui.bulk) { ui.bulk.full = e.target.checked; render(true); }
  if (id === 'impPhotos' && f.length) { const n = [...f]; e.target.value = ''; await takeFiles(n); render(true); }
  if (id === 'imgFiles') { ui.imgFiles = [...f].slice(0, 60); $('#imgCount').textContent = ui.imgFiles.length + ' selected'; }
  if (id === 'repSpan') { DB.settings.rep = { ...repSet(), span: +e.target.value }; ui.repEnd = ''; save(); render(true); return; }
  if (id === 'logoIn' && f[0]) { try { const l = await readLogo(f[0]); ui.newLogo = l.src; ui.newColour = l.color; ownSwatch(true); relook(); toast('The app now matches your logo'); } catch (err) { toast('Could not read that picture. Please choose a JPG or PNG.'); } e.target.value = ''; return; }
  if (e.target.name === 'color' && e.target.closest('[data-form=setup]')) { paint(e.target.value); return; }
  if (id === 'notePhotoIn' && f[0]) { try { const b = await createImageBitmap(f[0]), s = Math.min(1, 900 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); ui.notePhoto = c.toDataURL('image/jpeg', 0.72); $('#notePhotoPrev').innerHTML = `<img class="photo" alt="Reference" src="${ui.notePhoto}">`; } catch (err) { toast('Could not read that photo'); } }
  if (id === 'afterIn' && f.length) {
    const o = DB.orders.find(x => x.id === ui.id); if (!o) return; o.after = o.after || []; let n = 0;
    for (const file of [...f].slice(0, 6)) { if (o.after.length >= 6) { toast('Up to 6 finished photos per order'); break; } try { const b = await shrink(file, 1000, 0.8), pid = uid(); await pput(pid, b); o.after.push(pid); n++; } catch (err) { toast('Skipped a photo that could not be read'); } }
    e.target.value = ''; if (n) { save(); render(true); toast(n + ' photo' + (n > 1 ? 's' : '') + ' added'); }
  }
  if (id === 'vidFile' && f[0]) { const v = $('#vid'); if (ui.vidUrl) URL.revokeObjectURL(ui.vidUrl); ui.vidUrl = URL.createObjectURL(f[0]); v.src = ui.vidUrl; v.classList.remove('hide'); $('#vidTools').classList.remove('hide'); v.onloadedmetadata = () => { const d = Math.floor(v.duration * 10) / 10; ['vS', 'vE'].forEach(k => { $('#' + k).max = d; }); $('#vS').value = 0; $('#vE').value = d; $('#vSv').textContent = '0.0'; $('#vEv').textContent = d.toFixed(1); }; }
  if (id === 'impFile' && f[0]) { try { const j = JSON.parse(await f[0].text()); if (!['bakers-app', 'cc-baker'].includes(j.app)) throw new Error('bad'); ui.pendingImport = j; openSheet(`<h2>${j.kind === 'photos' ? 'Restore photos' : 'Restore backup'}</h2><p class="mut">${j.kind === 'photos' ? 'This adds the photos to this phone. Nothing else changes. Restore the data file first.' : 'This replaces everything on this phone.'}${j.enc ? ' Enter the backup password.' : ''}</p><form data-form="restore">${j.enc ? '<label>Password</label><input name="pw" type="password" autocomplete="off">' : ''}<div class="btns"><button class="btn red" type="submit">Restore</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`); } catch (err) { toast('That is not a Bakers App backup'); } e.target.value = ''; }
});
/* ---------- reminders, calendar alarms, who-to-message suggestions, flyer ---------- */
const dayDiff = d => Math.round((new Date(d + 'T00:00') - new Date(today() + 'T00:00')) / 864e5);
function reminders() {
  const act = DB.orders.filter(o => !['delivered', 'cancelled'].includes(o.status) && o.delivery), by = (a, b) => (a.delivery + a.time).localeCompare(b.delivery + b.time);
  return { overdue: act.filter(o => dayDiff(o.delivery) < 0).sort(by), today: act.filter(o => dayDiff(o.delivery) === 0).sort(by), tomorrow: act.filter(o => dayDiff(o.delivery) === 1).sort(by), owed: DB.orders.filter(o => o.status === 'delivered' && bal(o) > 0) };
}
function reminderCard() {
  const r = reminders(), n = r.overdue.length + r.today.length + r.tomorrow.length + r.owed.length;
  if (!n) return '<div class="card"><small>🔔 Reminders</small><div><b>Nothing due today or tomorrow.</b></div></div>';
  const line = (o, tag, cls) => `<div class="item" data-go="order/${esc(o.id)}"><div><b>${esc(cust(o.custId).name)} · ${esc(o.cake)} ${o.weight} kg</b><small>${fdate(o.delivery)} ${esc(ftime(o.time))}${bal(o) > 0 ? ' · Due ' + inr(bal(o)) : ' · Paid'}</small></div><span class="pill ${cls}">${tag}</span></div>`;
  const cal = [...r.overdue, ...r.today, ...r.tomorrow].length;
  return `<div class="card remind"><div class="row"><h3>🔔 Reminders</h3>${cal ? '<button class="chip" data-act="calall">📅 Add to calendar</button>' : ''}</div>
    ${r.overdue.map(o => line(o, 'Late', 'late')).join('')}${r.today.map(o => line(o, 'Today', 'soon')).join('')}${r.tomorrow.map(o => line(o, 'Tomorrow', 'next')).join('')}${r.owed.map(o => line(o, 'Payment due', 'late')).join('')}</div>`;
}
const icsEsc = s => String(s).replace(/[\\;,]/g, m => '\\' + m).replace(/\r?\n/g, '\\n');
const icsT = d => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00';
function makeIcs(orders) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bakers App//Baker//EN', 'CALSCALE:GREGORIAN'], stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  orders.forEach(o => {
    const [h, m] = (o.time || '17:00').split(':').map(Number), [y, mo, d] = o.delivery.split('-').map(Number), s = new Date(y, mo - 1, d, h, m), e = new Date(y, mo - 1, d, h, m + 60);
    L.push('BEGIN:VEVENT', 'UID:' + o.id + '@bakers-app', 'DTSTAMP:' + stamp, 'DTSTART:' + icsT(s), 'DTEND:' + icsT(e), 'SUMMARY:' + icsEsc('Deliver ' + o.cake + ' ' + o.weight + ' kg to ' + cust(o.custId).name), 'DESCRIPTION:' + icsEsc(o.details || 'Bakers App order'),
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:Cake delivery tomorrow', 'END:VALARM', 'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Cake delivery in 2 hours', 'END:VALARM', 'END:VEVENT');
  });
  L.push('END:VCALENDAR'); return new Blob([L.join('\r\n')], { type: 'text/calendar' });
}
const ordinal = n => { n = +n; return n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'); };
function monthlyIcs(day, time) {
  const t = new Date(), [hh, mm] = time.split(':').map(Number), stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  let first = new Date(t.getFullYear(), t.getMonth(), day, hh, mm); if (first <= t) first = new Date(t.getFullYear(), t.getMonth() + 1, day, hh, mm);
  const title = 'Save Bakers App monthly backup';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bakers App//Baker//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', 'UID:monthly-backup@bakers-app', 'DTSTAMP:' + stamp, 'DTSTART:' + icsT(first), 'DTEND:' + icsT(new Date(first.getTime() + 15 * 60000)), 'RRULE:FREQ=MONTHLY;BYMONTHDAY=' + day, 'SUMMARY:' + icsEsc(title),
    'DESCRIPTION:' + icsEsc('Open Bakers App, tap Save file on the Monthly backup card, then Send to laptop. On the laptop, open the dashboard and add both files.'), 'BEGIN:VALARM', 'TRIGGER:PT0S', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(title), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  return new Blob([L.join('\r\n')], { type: 'text/calendar' });
}
const nextOccasion = ds => { const [, m, d] = ds.split('-').map(Number), now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()); let n = new Date(now.getFullYear(), m - 1, d); if (n < t0) n = new Date(now.getFullYear() + 1, m - 1, d); return Math.round((n - t0) / 864e5); };
function suggestions() {
  const sent = DB.settings.out || {}, out = [], by = ordersByCust();
  DB.customers.forEach(c => {
    const os = (by.get(c.id) || []).filter(o => live(o) && o.delivery); if (!os.length || !c.phone) return;
    if (os.some(o => !['delivered', 'cancelled'].includes(o.status))) return;
    if (sent[c.id] && -dayDiff(sent[c.id]) < 14) return;
    const gap = -dayDiff(os.map(o => o.delivery).sort().pop()), cnt = {}; os.forEach(o => { cnt[o.cake] = (cnt[o.cake] || 0) + 1; });
    const fav = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0], reasons = []; let score = sum(os, paid) / 500, occ = null, word = '';
    os.forEach(o => { const mt = /birthday|b'day|bday|anniversary|wedding/i.exec([o.cake, o.details, o.msg, o.notes].join(' ')); if (mt && !occ) { occ = o; word = /anniv/i.test(mt[0]) ? 'anniversary' : /wedding/i.test(mt[0]) ? 'wedding' : 'birthday'; } });
    if (occ) { const dd = nextOccasion(occ.delivery); if (dd <= 30 && -dayDiff(occ.delivery) > 300) { reasons.push(`${word} cake was on ${fdate(occ.delivery)}, it comes round again in ${dd} day${dd === 1 ? '' : 's'}`); score += 100 - dd; } else occ = null; }
    if (os.length >= 2 && gap >= 30) { reasons.push(`Repeat customer (${os.length} orders), last order ${gap} days ago`); score += 50 + Math.min(gap, 120) / 4; }
    else if (os.length === 1 && gap >= 45) { reasons.push(`Ordered once, ${gap} days ago`); score += 25; }
    if (reasons.length) out.push({ c, fav, os, gap, reasons, score, occ, word });
  });
  return out.sort((a, b) => b.score - a.score).slice(0, 10);
}
function outreachTile() { const n = suggestions().length; return n ? `<div class="card" data-go="outreach"><div class="row"><div><small>💡 Time to reach out</small><b>${n} customer${n > 1 ? 's' : ''} to message with new cake ideas</b></div><span>›</span></div></div>` : ''; }
const msgFor = s => `Hi ${s.c.name.split(' ')[0]}, this is ${DB.settings.shop}! ${s.occ ? `Your ${s.word} cake was on ${fdate(s.occ.delivery)} and the date is coming up again.` : `It has been a while since your last ${s.fav}.`} We have some new cake ideas for you. I will send the flyer here. Tell me what you like and I will book your cake 🎂`;
function pageOutreach() {
  const F = DB.settings.fly || { head: 'New cake ideas for you 🎂', offer: '', items: [] }, sug = suggestions(), tr = DB.trends.slice().sort((a, b) => b.score - a.score).map(t => t.topic.slice(0, 30));
  const nm = i => (F.items[i] && F.items[i].n) || (F.items.length ? '' : tr[i] || ''), pr = i => (F.items[i] && F.items[i].p) || '';
  const html = `<div class="card"><h3>💡 Who to message</h3><p class="note">Picked from your order history: repeat customers who have gone quiet, and birthday or anniversary cakes coming round again. Tap Message to open WhatsApp with the words ready, then attach the flyer.</p>
    ${sug.map(s => `<div class="refitem"><div><b>${esc(s.c.name)}</b><small>${s.reasons.map(esc).join(' · ')}</small><small>Usually orders ${esc(s.fav)} · ${s.os.length} order${s.os.length > 1 ? 's' : ''}</small></div><div class="btns"><a class="btn sec" data-act="outmsg" data-id="${esc(s.c.id)}" target="_blank" rel="noopener noreferrer" href="https://wa.me/${esc(waNum(s.c.phone))}?text=${encodeURIComponent(msgFor(s))}">💬 Message</a><button class="btn sec" data-act="outskip" data-id="${esc(s.c.id)}">Not now</button></div></div>`).join('') || '<div class="empty">No one to message right now. Check again after a few more orders.</div>'}</div>
  <form class="card" data-form="flyer"><h3>🎨 New cake ideas flyer</h3><p class="note">Names are filled from your Trends watchlist. Photos are optional and are only used to draw the flyer on this phone.</p>
    <label>Headline</label><input name="head" maxlength="50" value="${esc(F.head)}">
    ${[0, 1, 2, 3].map(i => `<div class="refitem"><b>Cake ${i + 1}</b><div class="grid2"><input name="n${i}" maxlength="30" placeholder="Cake name" aria-label="Cake ${i + 1} name" value="${esc(nm(i))}"><input name="p${i}" maxlength="14" placeholder="₹ price" aria-label="Cake ${i + 1} price" value="${esc(pr(i))}"></div><input type="file" name="fp${i}" accept="image/*" aria-label="Cake ${i + 1} photo"></div>`).join('')}
    <label>Offer or note (optional)</label><input name="offer" maxlength="70" placeholder="e.g. Book before 31 Dec and get free delivery" value="${esc(F.offer)}">
    <div class="btns one"><button class="btn" type="submit">Make flyer</button>${ui.flyBlob ? '<button class="btn sec" type="button" data-act="flyshare">Share last flyer</button>' : ''}</div></form>`;
  return { t: 'Flyer & outreach', back: 'tools', html };
}
async function makeFlyer(F, files) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 1080, 1350);
  { const t = theme(DB.settings.color); g.addColorStop(0, t[1]); g.addColorStop(1, t[3]); } x.fillStyle = g; x.fillRect(0, 0, 1080, 1350); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
  x.font = 'bold 66px sans-serif'; { const lg = drawLogo(x, 115, 125, 80), cx = lg ? 625 : 540, mw = lg ? 800 : 980; x.fillText(F.head || 'New cake ideas', cx, 100, mw); x.font = '38px sans-serif'; x.fillText(shopName(), cx, 170, mw); }
  const n = F.items.length, cols = n === 1 ? 1 : 2, rows = Math.ceil(n / cols), gap = 24, tw = (980 - (cols - 1) * gap) / cols, th = (860 - (rows - 1) * gap) / rows;
  for (let i = 0; i < n; i++) {
    let px = 50 + (i % cols) * (tw + gap); const py = 240 + Math.floor(i / cols) * (th + gap), ph = th - 120; if (cols === 2 && n % 2 === 1 && i === n - 1) px = 50 + (980 - tw) / 2;
    x.save(); rr(x, px, py, tw, th, 28); x.clip(); x.fillStyle = '#fff'; x.fillRect(px, py, tw, th);
    if (files[i] && files[i].size) { const b = await createImageBitmap(files[i]), s = Math.max(tw / b.width, ph / b.height); x.save(); x.beginPath(); x.rect(px, py, tw, ph); x.clip(); x.drawImage(b, px + (tw - b.width * s) / 2, py + (ph - b.height * s) / 2, b.width * s, b.height * s); x.restore(); }
    else { const t = x.createLinearGradient(px, py, px + tw, py + ph); { const q = theme(DB.settings.color); t.addColorStop(0, mix(q[2], 0.86)); t.addColorStop(1, mix(q[3], 0.76)); } x.fillStyle = t; x.fillRect(px, py, tw, ph); x.font = Math.round(Math.min(tw, ph) * 0.4) + 'px sans-serif'; x.fillText('🎂', px + tw / 2, py + ph / 2); }
    x.fillStyle = '#2a0f3c'; x.font = 'bold 36px sans-serif'; x.fillText(F.items[i].n, px + tw / 2, py + th - 72, tw - 30); x.fillStyle = theme(DB.settings.color)[2]; x.font = 'bold 32px sans-serif'; x.fillText(F.items[i].p, px + tw / 2, py + th - 28, tw - 30); x.restore();
  }
  x.fillStyle = '#fff'; x.font = 'bold 40px sans-serif'; if (F.offer) x.fillText(F.offer, 540, 1180, 980); x.font = '36px sans-serif'; x.fillText(DB.settings.phone ? 'Order on WhatsApp: ' + DB.settings.phone : 'Message us to book', 540, 1250, 980); x.font = '30px sans-serif'; x.fillText('Made fresh to order', 540, 1305, 980);
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
}

/* ---------- customer reviews & feedback (kept on the order) ---------- */
function stars(n) { return '★'.repeat(n) + '☆'.repeat(5 - n); }
const reviewed = () => DB.orders.filter(o => o.review);
function reviewTile() {
  const rs = reviewed(); if (!rs.length) return '';
  const avg = sum(rs, o => o.review.stars) / rs.length;
  return `<div class="card" data-go="reviews"><div class="row"><div><small>⭐ Customer reviews</small><b>${avg.toFixed(1)} out of 5 · ${rs.length} review${rs.length > 1 ? 's' : ''}</b></div><span class="stars">${stars(Math.round(avg))}</span></div></div>`;
}
function pageReviews() {
  const rs = reviewed().sort((a, b) => b.review.date.localeCompare(a.review.date)), avg = rs.length ? sum(rs, o => o.review.stars) / rs.length : 0;
  const waiting = DB.orders.filter(o => o.status === 'delivered' && !o.review).sort((a, b) => b.delivery.localeCompare(a.delivery));
  const html = `<div class="card"><div class="row"><h3>Customer reviews</h3><b>${rs.length ? avg.toFixed(1) + ' ★' : '—'}</b></div><small>${rs.length} review${rs.length === 1 ? '' : 's'}</small>
    ${[5, 4, 3, 2, 1].map(n => { const k = rs.filter(o => o.review.stars === n).length; return `<div class="rank"><div class="row"><span>${n} ★</span><small>${k}</small></div>${bar(rs.length ? k / rs.length * 100 : 0)}</div>`; }).join('')}${CATS.map(c => { const l = rs.filter(o => o.review[c[0]]); return l.length ? `<div class="row"><span>${c[2]}</span><b>${(sum(l, o => o.review[c[0]]) / l.length).toFixed(1)} ★</b></div>` : ''; }).join('')}</div>
  <div class="btns one"><button class="btn" data-go="feedback">💬 Feedback from WhatsApp</button></div>
  <div class="card"><h3>Waiting for feedback${waiting.length > 50 ? ' (latest 50 of ' + waiting.length + ')' : ''}</h3>${waiting.slice(0, 50).map(o => `<div class="item" data-go="order/${esc(o.id)}"><div><b>${esc(cust(o.custId).name)}</b><small>${esc(o.cake)} · ${fdate(o.delivery)}</small></div><small>Ask ›</small></div>`).join('') || '<div class="empty">Every delivered order has feedback.</div>'}</div>
  <div class="card"><h3>All reviews</h3>${rs.slice(0, ui.rlimit || 50).map(o => `<div class="item" data-go="order/${esc(o.id)}"><div><b>${esc(cust(o.custId).name)} · ${esc(o.cake)}</b><div class="stars" role="img" aria-label="${o.review.stars} out of 5 stars">${stars(o.review.stars)}</div><small>${esc(o.review.text) || 'No comment'}</small>${catsOf(o.review).length ? rates(o.review) : ''}${o.review.imp ? `<small>To improve: ${esc(o.review.imp)}</small>` : ''}</div><small>${fdate(o.review.date)}</small></div>`).join('') || '<div class="empty">No reviews yet. Open a delivered order and tap Ask for review.</div>'}</div>${rs.length > (ui.rlimit || 50) ? `<div class="btns one"><button class="btn sec" data-act="rmore">Show more (${rs.length - (ui.rlimit || 50)} left)</button></div>` : ''}`;
  return { t: 'Reviews', back: 'tools', html };
}
function reviewSheet(o, pre, hint) {
  const v = pre || o.review || { text: '', imp: '', pub: false }, some = catsOf(v).length;
  openSheet(`<h2>Customer review</h2>${o.no ? `<p class="mut">${esc(o.no)} · ${esc(cust(o.custId).name)}</p>` : ''}${hint ? `<div class="banner">${esc(hint)}</div>` : ''}<form data-form="review" data-id="${esc(o.id)}">${CATS.map(c => starRow(c[0], c[2], v[c[0]])).join('')}
    ${starRow('stars', 'Overall, only if they did not rate the three', some ? 0 : v.stars)}
    <label>What did the customer say?</label><textarea name="text" rows="4" maxlength="500">${esc(v.text)}</textarea>
    <label>Note to self: what to improve</label><textarea name="imp" rows="2" maxlength="300">${esc(v.imp)}</textarea>
    <label class="chk"><input type="checkbox" name="pub"${v.pub ? ' checked' : ''}> The customer is OK with me posting this (4 or 5 stars only)</label>
    <div class="btns"><button class="btn" type="submit">Save</button>${o.review ? `<button class="btn red" type="button" data-act="delreview" data-id="${esc(o.id)}">Remove</button>` : '<button class="btn sec" type="button" data-act="close">Cancel</button>'}</div></form>`);
}
function wrapLines(x, t, maxW) { const out = []; let line = ''; for (const w of t.split(/\s+/)) { const tt = line ? line + ' ' + w : w; if (x.measureText(tt).width > maxW && line) { out.push(line); line = w; } else line = tt; } if (line) out.push(line); return out; }
function makeCard(o) {
  const c = document.createElement('canvas'); c.width = c.height = 1080; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 1080, 1080);
  { const t = theme(DB.settings.color); g.addColorStop(0, t[1]); g.addColorStop(1, t[3]); } x.fillStyle = g; x.fillRect(0, 0, 1080, 1080); x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#fff'; x.font = 'bold 64px sans-serif'; { const lg = drawLogo(x, 115, 115, 80); x.fillStyle = '#fff'; x.fillText(shopName(), lg ? 625 : 540, 110, lg ? 800 : 980); }
  x.fillStyle = '#ffd66b'; x.font = '110px sans-serif'; x.fillText(stars(o.review.stars), 540, 260, 980);
  x.fillStyle = '#fff'; x.font = 'italic 50px sans-serif';
  const t = o.review.text ? wrapLines(x, '“' + o.review.text + '”', 880) : ['Rated ' + o.review.stars + ' out of 5'], ls = t.slice(0, 8); if (t.length > 8) ls[7] = ls[7].replace(/\s*\S*$/, '') + '…”';
  ls.forEach((l, i) => x.fillText(l, 540, 410 + i * 68, 940));
  x.font = 'bold 42px sans-serif'; x.fillText('— ' + (cust(o.custId).name.split(' ')[0] || 'Customer') + ', ' + o.cake, 540, 960, 980);
  x.font = '32px sans-serif'; x.fillText(DB.settings.phone ? 'Order yours: ' + DB.settings.phone : 'Made with love', 540, 1030, 980);
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
}

/* ---------- order photos (customer reference + finished cake) and before/after slides ----------
   Photos live in IndexedDB on this phone (much roomier than localStorage). The order only keeps their ids. */
function pdb() { return new Promise((ok, no) => { const r = indexedDB.open('bka_photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function pput(id, blob) { const d = await pdb(); return new Promise((ok, no) => { const t = d.transaction('p', 'readwrite'); t.objectStore('p').put(blob, id); t.oncomplete = () => { d.close(); ok(); }; t.onerror = () => no(t.error); }); }
async function pget(id) { const d = await pdb(); return new Promise((ok, no) => { const r = d.transaction('p').objectStore('p').get(id); r.onsuccess = () => { d.close(); ok(r.result || null); }; r.onerror = () => no(r.error); }); }
async function pdel(ids) { if (!ids.length) return; try { const d = await pdb(); await new Promise(ok => { const t = d.transaction('p', 'readwrite'), s = t.objectStore('p'); ids.forEach(i => s.delete(i)); t.oncomplete = () => { d.close(); ok(); }; t.onerror = () => ok(); }); } catch (e) { /* nothing to delete */ } }
const orderPhotoIds = o => [...(o.refs || []).map(r => r.id), ...(o.after || [])];
async function shrink(file, max, q) { const b = await createImageBitmap(file), s = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/jpeg', q)); }
async function allPhotos() { const out = {}; for (const o of DB.orders) for (const id of orderPhotoIds(o)) { const b = await pget(id); if (b) out[id] = await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(b); }); } return out; }
function dataBlob(u) { const [h, b] = u.split(','), bin = atob(b), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: 'image/jpeg' }); }
function rr(x, px, py, w, h, r) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); }
async function makeSlide(rb, ab, o) {
  const [r, a] = await Promise.all([createImageBitmap(rb), createImageBitmap(ab)]), W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, W, H); { const t = theme(DB.settings.color); g.addColorStop(0, t[1]); g.addColorStop(1, t[3]); } x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
  x.font = 'bold 76px sans-serif'; const lg = drawLogo(x, 115, 115, 80), hx = lg ? 625 : W / 2, hw = lg ? 800 : W - 100; x.fillText(shopName(), hx, 90, hw);
  x.font = '40px sans-serif'; x.fillText(o.cake + ' · Before & After', hx, 160, hw);
  const pw = 480, ph = 760, y = 220;
  [[r, 50], [a, 550]].forEach(([im, px]) => { x.save(); rr(x, px, y, pw, ph, 28); x.clip(); const s = Math.max(pw / im.width, ph / im.height), w = im.width * s, h = im.height * s; x.drawImage(im, px + (pw - w) / 2, y + (ph - h) / 2, w, h); x.restore(); });
  x.beginPath(); x.arc(W / 2, y + ph / 2, 38, 0, 7); x.fillStyle = '#fff'; x.fill(); x.fillStyle = theme(DB.settings.color)[2]; x.font = 'bold 48px sans-serif'; x.fillText('→', W / 2, y + ph / 2 + 3);
  x.fillStyle = '#fff'; x.font = 'bold 36px sans-serif'; x.fillText('Your idea', 290, y + ph + 55); x.fillText('Our creation', 790, y + ph + 55);
  x.font = '34px sans-serif'; x.fillText(DB.settings.phone ? 'Order yours: ' + DB.settings.phone : 'Made with love', W / 2, 1250, W - 100);
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
}
let purls = [], surls = [];
async function buildSlides(box) {
  const o = DB.orders.find(x => x.id === ui.id); if (!o) return;
  const refs = o.refs || [], aft = o.after || []; if (!refs.length || !aft.length) return;
  surls.forEach(u => URL.revokeObjectURL(u)); surls = []; ui.slides = [];
  const tok = ui.slideTok = uid(); let html = '';
  try {
    for (let i = 0; i < Math.max(refs.length, aft.length); i++) {
      const rb = await pget(refs[Math.min(i, refs.length - 1)].id), ab = await pget(aft[Math.min(i, aft.length - 1)]);
      if (!rb || !ab) continue;
      const blob = await makeSlide(rb, ab, o); if (ui.slideTok !== tok) return;
      const k = ui.slides.push(blob) - 1, u = URL.createObjectURL(blob); surls.push(u);
      html += `<div class="refitem"><img class="photo slide" alt="Before and after slide ${k + 1}" src="${u}"><div class="btns"><button class="btn" data-act="slidesave" data-k="${k}">Save slide</button><button class="btn sec" data-act="slideshare" data-k="${k}">Share</button></div></div>`;
    }
  } catch (e) { box.textContent = 'Could not build the slide.'; return; }
  box.innerHTML = html || 'Some photos are missing.';
}
function bindAfter() {
  purls.forEach(u => URL.revokeObjectURL(u)); purls = [];
  document.querySelectorAll('img[data-pid]').forEach(async im => { try { const b = await pget(im.dataset.pid); if (b) { const u = URL.createObjectURL(b); purls.push(u); im.src = u; } } catch (e) { /* photo not found */ } });
  const box = $('#slideBox'); if (box) buildSlides(box);
  dotOwn();
}

/* ---------- lock screen ---------- */
function showLock() {
  if (!DB.settings.pinHash) return;
  $('#lock').innerHTML = `<div class="lockbox">${logoTag('biglogo')}<h2>${esc(shopName())}</h2><p class="mut">Enter your PIN</p><form data-form="unlock"><input name="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="6" required aria-label="PIN"><div class="btns one"><button class="btn" type="submit">Unlock</button></div></form><p id="lockmsg" class="out"></p></div>`;
  $('#lock').classList.remove('hide');
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); saveLast(); } else { if (DB.settings.pinHash && hiddenAt && Date.now() - hiddenAt > 60000) showLock(); } });

window.addEventListener('hashchange', route);
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { /* offline mode unavailable */ });
loadBrand();
/* opening screen: the baker's own logo and name, tap to skip or it fades after 3 seconds */
const sp = $('#splash');
if (sp && !DB.settings.shop) sp.remove();
else if (sp) { $('#spBrand').innerHTML = logoTag('biglogo') + `<h2>${esc(shopName())}</h2>`; sp.setAttribute('aria-label', shopName()); const hide = () => { sp.classList.add('fade'); setTimeout(() => sp.remove(), 600); }; sp.addEventListener('click', hide); setTimeout(hide, 3000); }
if (DB.orders.some(o => !o.no && !o.d)) save(); /* orders from before numbering get theirs once */
const back = driveBack(); showLock(); resumeLast(); route(); if (back) back();
{ const r = reminders(), n = r.today.length + r.overdue.length; if (n) setTimeout(() => toast(r.today.length ? `You have ${r.today.length} deliver${r.today.length > 1 ? 'ies' : 'y'} today` : `${n} order${n > 1 ? 's are' : ' is'} late`), 3500); }
})();
