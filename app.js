'use strict';
/* CreamyCheers Baker – a private, on-device CRM for a home cake baker.
   - All data lives in this phone's browser storage. Nothing is uploaded anywhere.
   - No third-party code. The only optional network call is a read-only YouTube search (Settings > key). */
(() => {
const KEY = 'cc_baker_v1';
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
const waNum = p => { const d = String(p || '').replace(/\D/g, ''); return d.length === 10 ? '91' + d : d; };
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB';

const STATUS = ['new', 'confirmed', 'baking', 'ready', 'delivered', 'cancelled'];
const CAKES = ['Chocolate Truffle', 'Black Forest', 'Red Velvet', 'Butterscotch', 'Pineapple', 'Fresh Fruit', 'Rasmalai', 'Photo Cake', 'Custom Cake'];
const EXP_CATS = ['Ingredients', 'Packaging', 'Gas / Electricity', 'Delivery', 'Equipment', 'Marketing', 'Other'];
const NOTE_FIELDS = [['flavour', 'Flavour'], ['size', 'Size / servings'], ['theme', 'Theme / design'], ['colours', 'Colours'], ['msg', 'Message on cake'], ['allergy', 'Allergies / eggless'], ['topper', 'Toppers / extras'], ['budget', 'Budget']];

/* ---------- storage ---------- */
const defaults = () => ({ v: 1, settings: { shop: 'CreamyCheers', owner: '', phone: '', upi: '', address: '', fssai: '', gst: 0, invNo: 0, pinHash: '', pinSalt: '', yt: '', demo: false }, customers: [], orders: [], expenses: [], invoices: [], notes: [], trends: [] });
function load() {
  try { const j = JSON.parse(localStorage.getItem(KEY)); if (j && j.v === 1) { const d = defaults(); return { ...d, ...j, settings: { ...d.settings, ...j.settings } }; } } catch (e) { /* fall through to fresh data */ }
  const d = defaults(); seed(d); return d;
}
let DB = load();
const noKey = () => ({ ...DB, settings: { ...DB.settings, sign: undefined } });
function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { toast('Storage is full. Export a backup and remove old photos.'); } }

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
const cust = id => DB.customers.find(c => c.id === id) || { id: '', name: 'Unknown', phone: '', address: '' };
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
const ui = { route: 'home', id: '', month: mkey(today()), ofilter: 'active', mtab: 'all', notePhoto: '', imgFiles: [], imgOut: [], vidUrl: '', vidOut: '', ytRes: null };
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hide'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hide'), 3200); }
function openSheet(html) { $('#sheet').innerHTML = `<div class="sheetbox">${html}</div>`; $('#sheet').classList.remove('hide'); }
function closeSheet() { $('#sheet').classList.add('hide'); $('#sheet').innerHTML = ''; }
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
  ${reminderCard()}${monthlyCard()}${outreachTile()}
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
  <div class="card"><h3>Money in vs out (6 months)</h3>${chart6(mk)}<div class="legend"><span><i class="dot i"></i>In</span><span><i class="dot o"></i>Out</span></div></div>
  <div class="card"><h3>Cake popularity · ${esc(mname(mk))}</h3>
    ${s.cakes.length ? s.cakes.map((c, i) => `<div class="rank ${i === 0 ? 'top1' : ''}"><div class="row"><span>${i === 0 ? '👑 ' : ''}${esc(c.name)}</span><small>${c.n} orders · ${inr(c.rev)}</small></div>${bar(c.n / mx * 100)}</div>`).join('') : '<div class="empty">Nothing yet.</div>'}
  </div>
  <div class="card"><h3>Coming up</h3>
    ${up.length ? up.map(o => `<div class="item" data-go="order/${esc(o.id)}"><div><b>${esc(cust(o.custId).name)} · ${esc(o.cake)}</b><small>${fdate(o.delivery)} ${esc(ftime(o.time))}</small></div><div class="r">${pill(o.status)}</div></div>`).join('') : '<div class="empty">No pending deliveries.</div>'}
  </div>`;
  return { t: 'Dashboard', html };
}

function pageOrders() {
  const f = ui.ofilter;
  let list = DB.orders.slice();
  if (f === 'active') list = list.filter(o => !['delivered', 'cancelled'].includes(o.status)).sort((a, b) => a.delivery.localeCompare(b.delivery));
  else if (f === 'all') list.sort((a, b) => b.date.localeCompare(a.date));
  else list = list.filter(o => o.status === f).sort((a, b) => b.date.localeCompare(a.date));
  const chip = (k, l) => `<button class="chip ${f === k ? 'on' : ''}" data-act="ofilter" data-k="${k}">${l}</button>`;
  const html = `<div class="chips">${chip('active', 'Active')}${chip('delivered', 'Delivered')}${chip('cancelled', 'Cancelled')}${chip('all', 'All')}</div>
  <div class="card">${list.length ? list.map(o => `<div class="item" data-go="order/${esc(o.id)}"><div><b>${esc(cust(o.custId).name)}</b><small>${esc(o.cake)} · ${o.weight} kg · ${fdate(o.delivery)}</small></div><div class="r">${pill(o.status)}<small>${bal(o) > 0 && live(o) ? 'Due ' + inr(bal(o)) : inr(tot(o))}</small></div></div>`).join('') : '<div class="empty">No orders here.</div>'}</div>`;
  return { t: 'Orders', html, fab: 'neworder' };
}

function pageOrder(id) {
  const o = DB.orders.find(x => x.id === id);
  if (!o) return { t: 'Order', back: 'orders', html: '<div class="empty">Order not found.</div>' };
  const c = cust(o.custId), inv = DB.invoices.find(i => i.orderId === o.id), notes = DB.notes.filter(n => n.orderId === o.id);
  const msg = `Hi ${c.name}, this is ${DB.settings.shop} about your ${o.cake} (${o.weight} kg) for ${fdate(o.delivery)}.`;
  const html = `
  <div class="card"><div class="row"><h3>${esc(o.cake)} · ${o.weight} kg</h3>${pill(o.status)}</div>
    <dl class="kv"><dt>Customer</dt><dd>${esc(c.name)}</dd><dt>Phone</dt><dd>${esc(c.phone)}</dd><dt>Delivery</dt><dd>${fdate(o.delivery)} ${esc(ftime(o.time))}</dd>
    ${o.address ? `<dt>Address</dt><dd>${esc(o.address)}</dd>` : ''}${o.details ? `<dt>Details</dt><dd>${esc(o.details)}</dd>` : ''}${o.msg ? `<dt>Cake message</dt><dd>${esc(o.msg)}</dd>` : ''}${o.notes ? `<dt>Notes</dt><dd>${esc(o.notes)}</dd>` : ''}<dt>Booked</dt><dd>${fdate(o.date)}</dd></dl>
    <div class="btns">${c.phone ? `<a class="btn sec" href="tel:${esc(c.phone)}">📞 Call</a><a class="btn sec" target="_blank" rel="noopener noreferrer" href="https://wa.me/${esc(waNum(c.phone))}?text=${encodeURIComponent(msg)}">💬 WhatsApp</a>` : ''}</div>
    <div class="note">WhatsApp opens on your tap; nothing is sent automatically.</div></div>
  ${orderLinkCard(o)}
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
    ${o.review ? `<div class="stars" role="img" aria-label="${o.review.stars} out of 5 stars">${stars(o.review.stars)}</div><p>${o.review.text ? esc(o.review.text) : '<small>No comment written</small>'}</p>${o.review.imp ? `<dl class="kv"><dt>Note to self</dt><dd>${esc(o.review.imp)}</dd></dl>` : ''}<small>${fdate(o.review.date)} · ${o.review.pub ? 'OK to post publicly' : 'Private, not for posting'}</small>
      <div class="btns"><button class="btn sec" data-act="editreview" data-id="${esc(o.id)}">Edit review</button><button class="btn" data-act="reviewcard" data-id="${esc(o.id)}"${o.review.pub ? '' : ' disabled'}>🖼️ Review card</button></div>`
    : `<div class="empty">No feedback yet.</div><div class="btns">${c.phone ? `<a class="btn sec" target="_blank" rel="noopener noreferrer" href="https://wa.me/${esc(waNum(c.phone))}?text=${encodeURIComponent(`Hi ${c.name}, thank you for ordering the ${o.cake} from ${DB.settings.shop}! We would love your feedback. Please reply with a rating from 1 to 5 stars and a line about the cake.`)}">💬 Ask for review</a>` : ''}<button class="btn" data-act="editreview" data-id="${esc(o.id)}">+ Add review</button></div>`}</div>
  <div class="card"><h3>Documents</h3><div class="btns">
    ${inv ? `<button class="btn" data-go="invoice/${esc(inv.id)}">🧾 View invoice</button>` : `<button class="btn" data-act="mkinv" data-id="${esc(o.id)}">🧾 Create invoice</button>`}
    <button class="btn sec" data-go="note/new?order=${esc(o.id)}">📝 Customization note</button></div>
    ${notes.map(n => `<div class="item" data-go="note/${esc(n.id)}"><b>${esc(n.title)}</b><small>${fdate(n.date)}</small></div>`).join('')}</div>
  <div class="btns"><button class="btn sec" data-act="editorder" data-id="${esc(o.id)}">Edit order</button><button class="btn red" data-act="delorder" data-id="${esc(o.id)}">Delete</button></div>`;
  return { t: 'Order', back: 'orders', html };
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

function pageTools() {
  const tile = (go, ic, l) => `<div class="tile" data-go="${go}"><span>${ic}</span>${l}</div>`;
  return { t: 'Tools', html: `<div class="tiles">${tile('customers', '👥', 'Customers')}${tile('invoices', '🧾', 'Invoices')}${tile('notes', '📝', 'Cake notes')}${tile('reviews', '⭐', 'Reviews')}${tile('outreach', '📣', 'Flyer &amp; outreach')}${tile('trends', '📈', 'Trends')}${tile('photos', '🖼️', 'Photo editor')}${tile('video', '🎬', 'Video editor')}${tile('orderlink', '💬', 'Customer order link')}${tile('settings', '🔒', 'Settings & security')}</div>` };
}

function pageCustomers() {
  const rows = DB.customers.map(c => { const os = DB.orders.filter(o => o.custId === c.id && live(o)); return { c, n: os.length, spent: sum(os, paid), due: sum(os, o => Math.max(0, bal(o))) }; }).sort((a, b) => b.spent - a.spent);
  return { t: 'Customers', back: 'tools', html: `<div class="card">${rows.map(r => `<div class="item" data-go="customer/${esc(r.c.id)}"><div><b>${esc(r.c.name)}</b><small>${esc(r.c.phone)} · ${r.n} orders</small></div><div class="r"><b>${inr(r.spent)}</b>${r.due ? `<small class="out">Due ${inr(r.due)}</small>` : ''}</div></div>`).join('') || '<div class="empty">No customers yet. They are added when you create an order.</div>'}</div>` };
}
function pageCustomer(id) {
  const c = DB.customers.find(x => x.id === id); if (!c) return { t: 'Customer', back: 'customers', html: '<div class="empty">Not found.</div>' };
  const os = DB.orders.filter(o => o.custId === id).sort((a, b) => b.date.localeCompare(a.date));
  return { t: c.name, back: 'customers', html: `<div class="card"><dl class="kv"><dt>Phone</dt><dd>${esc(c.phone)}</dd><dt>Orders</dt><dd>${os.length}</dd><dt>Paid so far</dt><dd>${inr(sum(os.filter(live), paid))}</dd></dl></div><div class="card"><h3>Orders</h3>${os.map(o => `<div class="item" data-go="order/${esc(o.id)}"><div><b>${esc(o.cake)} · ${o.weight} kg</b><small>${fdate(o.date)}</small></div>${pill(o.status)}</div>`).join('')}</div>` };
}

function invTotals(inv) {
  const sub = sum(inv.lines, l => l.q * l.r), after = Math.max(0, sub - inv.discount), tax = Math.round(after * inv.taxPct / 100);
  return { sub, after, tax, total: after + tax };
}
function pageInvoices() {
  const rows = DB.invoices.slice().sort((a, b) => b.no.localeCompare(a.no));
  return { t: 'Invoices', back: 'tools', html: `<div class="card">${rows.map(i => { const o = DB.orders.find(x => x.id === i.orderId); return `<div class="item" data-go="invoice/${esc(i.id)}"><div><b>${esc(i.no)}</b><small>${esc(i.cust.name)} · ${fdate(i.date)}</small></div><b>${inr(invTotals(i).total)}</b></div>`; }).join('') || '<div class="empty">No invoices yet. Open an order and tap “Create invoice”.</div>'}</div>` };
}
function pageInvoice(id) {
  const i = DB.invoices.find(x => x.id === id); if (!i) return { t: 'Invoice', back: 'invoices', html: '<div class="empty">Not found.</div>' };
  const o = DB.orders.find(x => x.id === i.orderId), t = invTotals(i), p = o ? paid(o) : 0, S = DB.settings;
  const text = `${S.shop} invoice ${i.no}\n${i.lines.map(l => `${l.d}: ${inr(l.q * l.r)}`).join('\n')}\nTotal: ${inr(t.total)}\nPaid: ${inr(p)}\nBalance: ${inr(t.total - p)}${S.upi ? `\nPay by UPI: ${S.upi}` : ''}`;
  ui.shareText = text; ui.shareNo = i.no; ui.sharePhone = i.cust.phone;
  const html = `<div class="invoice"><div class="row"><div><h2>${esc(S.shop)}</h2><small>${esc(S.owner)} ${esc(S.phone)}<br>${esc(S.address)}${S.fssai ? '<br>FSSAI: ' + esc(S.fssai) : ''}</small></div><div class="r"><b>INVOICE</b><br>${esc(i.no)}<br><small>${fdate(i.date)}</small></div></div>
    <p><small>Bill to</small><br><b>${esc(i.cust.name)}</b> ${esc(i.cust.phone)}</p>
    <table><tr><th>Item</th><th class="num">Qty</th><th class="num">Amount</th></tr>${i.lines.map(l => `<tr><td>${esc(l.d)}</td><td class="num">${l.q}</td><td class="num">${inr(l.q * l.r)}</td></tr>`).join('')}
    <tr><td colspan="2">Subtotal</td><td class="num">${inr(t.sub)}</td></tr>${i.discount ? `<tr><td colspan="2">Discount</td><td class="num">− ${inr(i.discount)}</td></tr>` : ''}${i.taxPct ? `<tr><td colspan="2">Tax ${i.taxPct}%</td><td class="num">${inr(t.tax)}</td></tr>` : ''}
    <tr class="tot"><td colspan="2">Total</td><td class="num">${inr(t.total)}</td></tr><tr><td colspan="2">Paid</td><td class="num">${inr(p)}</td></tr><tr class="tot"><td colspan="2">Balance due</td><td class="num">${inr(t.total - p)}</td></tr></table>
    ${S.upi ? `<p>Pay by UPI: <b>${esc(S.upi)}</b></p>` : ''}<p><small>Thank you for ordering with ${esc(S.shop)}! 🎂</small></p></div>
    <div class="btns noprint"><button class="btn" data-act="printinv">🖨️ Print / Save PDF</button><button class="btn sec" data-act="shareinv">📤 Share text</button></div>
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

function pageSettings() {
  const S = DB.settings, secure = window.isSecureContext, ext = [...new Set(performance.getEntriesByType('resource').map(r => { try { return new URL(r.name).origin; } catch (e) { return ''; } }).filter(o => o && o !== location.origin))];
  const html = `
  <form class="card" data-form="shop"><h3>Your business</h3>
    <label>Shop name</label><input name="shop" value="${esc(S.shop)}" maxlength="60">
    <div class="grid2"><div><label>Your name</label><input name="owner" value="${esc(S.owner)}" maxlength="60"></div><div><label>Phone</label><input name="phone" value="${esc(S.phone)}" maxlength="15" inputmode="tel"></div></div>
    <label>Address</label><input name="address" value="${esc(S.address)}" maxlength="120">
    <div class="grid2"><div><label>UPI ID (shown on invoices)</label><input name="upi" value="${esc(S.upi)}" maxlength="60"></div><div><label>FSSAI no.</label><input name="fssai" value="${esc(S.fssai)}" maxlength="20"></div></div>
    <label>Tax on invoices (%) – 0 if not GST registered</label><input type="number" name="gst" min="0" max="28" step="0.5" value="${S.gst}">
    <div class="btns one"><button class="btn" type="submit">Save</button></div></form>
  <div class="card"><h3>🔒 App lock</h3><p class="note">${secure ? '' : 'PIN lock needs a secure (https) connection. '}A PIN stops other people opening the app on your phone. Your phone screen lock is still your main protection.</p>
    ${S.pinHash ? `<div class="btns"><button class="btn sec" data-act="pinset">Change PIN</button><button class="btn red" data-act="pinoff">Remove PIN</button></div>` : `<div class="btns one"><button class="btn" data-act="pinset"${secure ? '' : ' disabled'}>Set a PIN</button></div>`}</div>
  <div class="card"><h3>💾 Monthly backup</h3><p class="note">Once a month, save a file named <b>${esc(monthlyName(monthlyTarget() || today().slice(0, 7)))}</b> (and a matching <b>_photos</b> file) and add them to the laptop dashboard. ${S.lastMonthly ? 'Last saved: <b>' + esc(monthLabel(S.lastMonthly)) + '</b>.' : 'Not saved yet.'}</p>
    <div class="btns"><button class="btn" data-act="monthly">Save monthly backup</button><button class="btn sec" data-act="remmonth">📅 Remind me monthly</button></div>
    ${S.remDay ? `<p class="note">Reminder file made for the <b>${esc(S.remDay)}${ordinal(S.remDay)}</b> of every month at <b>${esc(S.remTime || '20:00')}</b>. Open the downloaded file once so your calendar adds it.</p>` : ''}</div>
  <div class="card"><h3>💾 Backup</h3><p class="note">Your data exists only on this phone. If you clear browser data or lose the phone it is gone, so back up often.</p>
    <div class="btns"><button class="btn" data-act="export">Export backup</button><button class="btn sec" data-act="import">Restore backup</button></div><input type="file" id="impFile" class="hide" accept=".json,application/json">
    <div class="btns one"><button class="btn sec" data-act="persist">Ask phone to keep my data safe</button></div></div>
  <form class="card" data-form="yt"><h3>▶️ YouTube key (optional)</h3><p class="note">Only used for the Trends search. Create a free key limited to “YouTube Data API v3”. It is stored only on this phone.</p>
    <input name="yt" type="password" autocomplete="off" placeholder="${S.yt ? 'Key saved – type to replace' : 'Paste key'}" maxlength="80"><div class="btns"><button class="btn" type="submit">Save key</button><button class="btn sec" type="button" data-act="ytclear">Remove key</button></div></form>
  <div class="card"><h3>🛡️ Privacy check</h3><dl class="kv"><dt>Secure context</dt><dd class="${secure ? 'ok' : 'warn'}">${secure ? 'Yes (https/localhost)' : 'No – use https'}</dd>
    <dt>Offline app</dt><dd>${'serviceWorker' in navigator ? 'Supported' : 'Not supported'}</dd>
    <dt>Allowed sites</dt><dd>Only googleapis.com (YouTube) and i.ytimg.com (thumbnails), enforced by the browser</dd>
    <dt>Contacted this session</dt><dd class="${ext.length ? 'warn' : 'ok'}">${ext.length ? esc(ext.join(', ')) : 'No outside sites'}</dd></dl></div>
  <div class="card"><h3>Data</h3><div class="btns one">${S.demo ? '<button class="btn sec" data-act="cleardemo">Clear demo data</button>' : ''}<button class="btn red" data-act="eraseall">Erase everything on this phone</button></div></div>`;
  return { t: 'Settings', back: 'tools', html };
}

const routes = { orderlink: pageOrderLink, home: pageHome, orders: pageOrders, order: pageOrder, money: pageMoney, tools: pageTools, customers: pageCustomers, customer: pageCustomer, invoices: pageInvoices, invoice: pageInvoice, notes: pageNotes, note: pageNote, reviews: pageReviews, outreach: pageOutreach, trends: pageTrends, photos: pagePhotos, video: pageVideo, settings: pageSettings };
const TABS = [['home', '🏠', 'Home'], ['orders', '🎂', 'Orders'], ['money', '💰', 'Money'], ['tools', '☰', 'Tools']];
const tabOf = r => ({ order: 'orders', home: 'home', orders: 'orders', money: 'money' }[r] || 'tools');

function render(keep) {
  const y = window.scrollY, page = (routes[ui.route] || pageHome)(ui.id);
  $('#app').innerHTML = `<header class="top">${page.back ? `<button class="iconbtn" data-go="${esc(page.back)}" aria-label="Back">‹</button>` : '<span class="logo">🎂</span>'}<h1>${esc(page.t)}</h1></header><main>${page.html}</main>
  ${page.fab ? `<button class="fab" data-act="${page.fab}" aria-label="Add">+</button>` : ''}
  <nav class="tabs">${TABS.map(([k, ic, l]) => `<button data-go="${k}" class="${tabOf(ui.route) === k ? 'on' : ''}"><span>${ic}</span>${l}</button>`).join('')}</nav>`;
  window.scrollTo(0, keep ? y : 0);
  bindAfter();
}
function route() { const h = (location.hash.slice(2) || 'home'), i = h.indexOf('/'); ui.route = i < 0 ? h : h.slice(0, i); ui.id = i < 0 ? '' : h.slice(i + 1); closeSheet(); render(); }

/* ---------- forms & actions ---------- */
function orderSheet(o) {
  const c = o ? cust(o.custId) : { name: '', phone: '' }, v = o || { cake: '', details: '', weight: 1, price: '', cc: '', cn: '', dc: '', date: today(), delivery: '', time: '17:00', address: '', msg: '', notes: '' };
  openSheet(`<h2>${o ? 'Edit order' : 'New order'}</h2><form data-form="order" data-id="${o ? esc(o.id) : ''}">
    <label>Customer name</label><input name="cname" required list="custlist" maxlength="60" value="${esc(c.name)}"><datalist id="custlist">${DB.customers.map(x => `<option value="${esc(x.name)}">`).join('')}</datalist>
    <label>Phone (10 digits)</label><input name="cphone" inputmode="tel" maxlength="15" value="${esc(c.phone)}">
    <label>Cake</label><input name="cake" required list="cakelist" maxlength="60" value="${esc(v.cake)}"><datalist id="cakelist">${CAKES.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
    <label>Flavour / design details</label><input name="details" maxlength="160" value="${esc(v.details)}">
    <div class="grid2"><div><label>Weight (kg)</label><input type="number" name="weight" required min="0.25" step="0.25" value="${v.weight}"></div><div><label>Price (₹)</label><input type="number" name="price" required min="0" step="1" value="${v.price}"></div></div>
    <div class="grid2"><div><label>Customization charges (₹)</label><input type="number" name="cc" min="0" step="1" value="${esc(v.cc || '')}"></div><div><label>Charges are for</label><input name="cn" maxlength="80" value="${esc(v.cn || '')}"></div></div>
    <label>Delivery charge (₹, none for Yashone Infinitee home pickup)</label><input type="number" name="dc" min="0" step="1" value="${esc(v.dc || '')}">
    <div class="grid2"><div><label>Booked on</label><input type="date" name="date" required value="${esc(v.date)}"></div><div><label>Delivery date</label><input type="date" name="delivery" required value="${esc(v.delivery)}"></div></div>
    <label>Delivery time</label><input type="time" name="time" value="${esc(v.time)}">
    <label>Delivery address</label><input name="address" maxlength="160" value="${esc(v.address)}">
    <label>Message on cake</label><input name="msg" maxlength="80" value="${esc(v.msg)}">
    <label>Notes</label><input name="notes" maxlength="200" value="${esc(v.notes)}">
    ${o ? '' : `<div class="grid2"><div><label>Advance received (₹)</label><input type="number" name="advance" min="0" step="1" value="0"></div><div><label>Method</label><select name="method"><option>UPI</option><option>Cash</option><option>Bank</option></select></div></div>`}
    <div class="btns"><button class="btn" type="submit">Save</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`);
}
function paySheet(id) { const o = DB.orders.find(x => x.id === id); openSheet(`<h2>Payment received</h2><p class="mut">Balance ${inr(bal(o))}</p><form data-form="pay" data-id="${esc(id)}"><label>Amount (₹)</label><input type="number" name="amt" required min="1" step="1" value="${Math.max(0, bal(o))}"><div class="grid2"><div><label>Date</label><input type="date" name="date" required value="${today()}"></div><div><label>Method</label><select name="method"><option>UPI</option><option>Cash</option><option>Bank</option></select></div></div><div class="btns"><button class="btn" type="submit">Save</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`); }
function expSheet(e) { const v = e || { date: today(), cat: 'Ingredients', amt: '', note: '', method: 'UPI' }; openSheet(`<h2>${e ? 'Edit cost' : 'Add cost'}</h2><form data-form="exp" data-id="${e ? esc(e.id) : ''}"><label>Category</label><select name="cat">${opts(EXP_CATS, v.cat)}</select><div class="grid2"><div><label>Amount (₹)</label><input type="number" name="amt" required min="1" step="1" value="${v.amt}"></div><div><label>Date</label><input type="date" name="date" required value="${esc(v.date)}"></div></div><label>Paid by</label><select name="method">${opts(['UPI', 'Cash', 'Card', 'Bank'], v.method)}</select><label>Note</label><input name="note" maxlength="120" value="${esc(v.note)}"><div class="btns"><button class="btn" type="submit">Save</button>${e ? `<button class="btn red" type="button" data-act="delexp" data-id="${esc(e.id)}">Delete</button>` : '<button class="btn sec" type="button" data-act="close">Cancel</button>'}</div></form>`); }
function confirmSheet(msg, act, id) { openSheet(`<h2>Are you sure?</h2><p>${esc(msg)}</p><div class="btns"><button class="btn red" data-act="${act}" data-id="${esc(id || '')}">Yes</button><button class="btn sec" data-act="close">No</button></div>`); }

const acts = {
  close: closeSheet,
  mprev: () => { ui.month = addM(ui.month, -1); render(true); }, mnext: () => { ui.month = addM(ui.month, 1); render(true); },
  ofilter: d => { ui.ofilter = d.k; render(true); }, mtab: d => { ui.mtab = d.k; render(true); },
  neworder: () => orderSheet(null), editorder: d => orderSheet(DB.orders.find(o => o.id === d.id)),
  setstatus: d => { DB.orders.find(o => o.id === d.id).status = d.k; save(); render(true); },
  addpay: d => paySheet(d.id),
  delpay: d => confirmSheet('Remove this payment?', 'delpay2', d.id + '|' + d.k),
  delpay2: d => { const [oid, pid] = d.id.split('|'), o = DB.orders.find(x => x.id === oid); o.pay = o.pay.filter(p => p.id !== pid); save(); closeSheet(); render(true); },
  delorder: d => confirmSheet('Delete this order and its payments? This cannot be undone.', 'delorder2', d.id),
  delorder2: d => { pdel(orderPhotoIds(DB.orders.find(o => o.id === d.id) || {})); DB.orders = DB.orders.filter(o => o.id !== d.id); DB.invoices = DB.invoices.filter(i => i.orderId !== d.id); save(); location.hash = '#/orders'; },
  newexp: () => expSheet(null), editexp: d => expSheet(DB.expenses.find(e => e.id === d.id)),
  delexp: d => { DB.expenses = DB.expenses.filter(e => e.id !== d.id); save(); closeSheet(); render(true); },
  mkinv: d => { const o = DB.orders.find(x => x.id === d.id); openSheet(`<h2>Create invoice</h2><form data-form="inv" data-id="${esc(o.id)}"><div class="grid2"><div><label>Delivery charge (₹)</label><input type="number" name="del" min="0" value="${isPickup(o.address) ? 0 : num(o.dc)}"></div><div><label>Discount (₹)</label><input type="number" name="disc" min="0" value="0"></div></div><label>Tax (%)</label><input type="number" name="tax" min="0" max="28" step="0.5" value="${DB.settings.gst}"><div class="btns"><button class="btn" type="submit">Create</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`); },
  printinv: () => window.print(),
  shareinv: async () => { try { if (navigator.share) await navigator.share({ title: ui.shareNo, text: ui.shareText }); else { await navigator.clipboard.writeText(ui.shareText); toast('Invoice text copied'); } } catch (e) { /* cancelled */ } },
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
  cleardemo2: () => { ['customers', 'orders', 'expenses', 'notes', 'trends', 'invoices'].forEach(k => { DB[k] = DB[k].filter(x => !x.d); }); DB.settings.demo = false; save(); closeSheet(); render(true); toast('Demo data cleared'); },
  eraseall: () => confirmSheet('Erase ALL data on this phone, including your orders and settings? Export a backup first.', 'eraseall2'),
  eraseall2: () => { localStorage.removeItem(KEY); try { indexedDB.deleteDatabase('cc_photos'); } catch (e) { /* none */ } DB = defaults(); closeSheet(); location.hash = '#/home'; render(); toast('All data erased'); },
  pinset: () => openSheet(`<h2>Set PIN</h2><form data-form="pin"><label>New PIN (4–6 digits)</label><input name="p1" type="password" inputmode="numeric" pattern="\\d{4,6}" required maxlength="6" autocomplete="off"><label>Repeat PIN</label><input name="p2" type="password" inputmode="numeric" pattern="\\d{4,6}" required maxlength="6" autocomplete="off"><div class="btns"><button class="btn" type="submit">Save PIN</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`),
  pinoff: () => { DB.settings.pinHash = ''; DB.settings.pinSalt = ''; save(); render(true); toast('PIN removed'); },
  export: () => openSheet(`<h2>Export backup</h2><p class="mut">Add a password to encrypt the file (recommended). Leave empty for a plain file.</p><form data-form="export"><label>Password (optional)</label><input name="pw" type="password" autocomplete="off" maxlength="60"><div class="btns"><button class="btn" type="submit">Export</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`),
  import: () => $('#impFile').click(),
  persist: async () => { try { toast((await navigator.storage.persist()) ? 'Phone will keep your data' : 'The phone did not grant it. Keep backups.'); } catch (e) { toast('Not supported here'); } },
  ytclear: () => { DB.settings.yt = ''; save(); render(true); toast('Key removed'); }
};

const forms = {
  order: d => {
    const id = $('form[data-form=order]').dataset.id, name = d.cname.trim(), phone = d.cphone.trim();
    if (num(d.weight) <= 0 || num(d.price) < 0) return toast('Check weight and price');
    let c = (phone && DB.customers.find(x => x.phone === phone)) || DB.customers.find(x => x.name.toLowerCase() === name.toLowerCase());
    if (!c) { c = { id: uid(), name, phone, address: d.address.trim() }; DB.customers.push(c); } else if (phone && !c.phone) c.phone = phone;
    const base = { custId: c.id, cake: d.cake.trim(), details: d.details.trim(), weight: num(d.weight), price: num(d.price), cc: Math.max(0, num(d.cc)), cn: String(d.cn || '').trim().slice(0, 80), dc: isPickup(d.address) ? 0 : Math.max(0, num(d.dc)), date: d.date, delivery: d.delivery, time: d.time, address: d.address.trim(), msg: d.msg.trim(), notes: d.notes.trim() };
    if (id) { const eo = DB.orders.find(o => o.id === id); Object.assign(eo, base); if (eo.lock) eo.lock = false; }
    else { const o = { id: uid(), status: 'new', pay: [], ...base }; if (num(d.advance) > 0) o.pay.push({ id: uid(), date: today(), amt: num(d.advance), method: d.method }); DB.orders.push(o); }
    save(); closeSheet(); render(true); toast('Order saved');
  },
  pay: d => { const o = DB.orders.find(x => x.id === $('form[data-form=pay]').dataset.id); if (num(d.amt) <= 0) return; o.pay.push({ id: uid(), date: d.date, amt: num(d.amt), method: d.method }); save(); closeSheet(); render(true); toast('Payment added'); },
  exp: d => { const id = $('form[data-form=exp]').dataset.id, e = { cat: d.cat, amt: num(d.amt), date: d.date, method: d.method, note: d.note.trim() }; if (e.amt <= 0) return; if (id) Object.assign(DB.expenses.find(x => x.id === id), e); else DB.expenses.push({ id: uid(), ...e }); save(); closeSheet(); render(true); },
  inv: d => {
    const o = DB.orders.find(x => x.id === $('form[data-form=inv]').dataset.id), c = cust(o.custId), lines = [{ d: `${o.cake} ${o.weight} kg`, q: 1, r: o.price }]; if (num(o.cc) > 0) lines.push({ d: o.cn ? 'Customization: ' + o.cn : 'Customization charges', q: 1, r: num(o.cc) });
    if (num(d.del) > 0) lines.push({ d: 'Delivery charge', q: 1, r: num(d.del) });
    const yr = new Date().getFullYear(); DB.settings.invNo++;
    const inv = { id: uid(), no: `CC-${yr}-${String(DB.settings.invNo).padStart(4, '0')}`, orderId: o.id, date: today(), lines, discount: num(d.disc), taxPct: num(d.tax), cust: { name: c.name, phone: c.phone } };
    DB.invoices.push(inv); save(); closeSheet(); location.hash = '#/invoice/' + inv.id;
  },
  note: d => {
    const id = $('form[data-form=note]').dataset.id, f = {}; NOTE_FIELDS.forEach(([k]) => { f[k] = (d['f_' + k] || '').trim(); });
    const n = { title: d.title.trim(), custId: d.custId, orderId: d.orderId, date: d.date, f, text: d.text.trim(), photo: ui.notePhoto };
    if (id) Object.assign(DB.notes.find(x => x.id === id), n); else DB.notes.push({ id: uid(), ...n });
    save(); location.hash = '#/notes'; toast('Note saved');
  },
  trend: d => { DB.trends.push({ id: uid(), platform: d.platform, topic: d.topic.trim(), note: d.note.trim(), score: Math.min(5, Math.max(1, Math.round(num(d.score) || 3))), date: today() }); save(); render(true); },
  shop: d => { const S = DB.settings; S.shop = d.shop.trim() || 'CreamyCheers'; S.owner = d.owner.trim(); S.phone = d.phone.trim(); S.address = d.address.trim(); S.upi = d.upi.trim(); S.fssai = d.fssai.trim(); S.gst = Math.min(28, Math.max(0, num(d.gst))); save(); toast('Saved'); },
  yt: d => { if (d.yt.trim()) { DB.settings.yt = d.yt.trim(); save(); render(true); toast('Key saved on this phone'); } },
  pin: async d => { if (d.p1 !== d.p2 || !/^\d{4,6}$/.test(d.p1)) return toast('PINs must match (4–6 digits)'); const h = await hashPin(d.p1); DB.settings.pinHash = h.hash; DB.settings.pinSalt = h.salt; save(); closeSheet(); render(true); toast('PIN set'); },
  export: async d => { const payload = JSON.stringify({ app: 'cc-baker', v: 1, at: new Date().toISOString(), data: noKey(), photos: await allPhotos() }); let blob, name = `cc-baker-backup-${today()}`; if (d.pw) { blob = new Blob([JSON.stringify(await encrypt(payload, d.pw))], { type: 'application/json' }); name += '-encrypted'; } else blob = new Blob([payload], { type: 'application/json' }); download(name + '.json', blob); closeSheet(); toast('Backup saved to your downloads'); },
  restore: async d => { try { const j = ui.pendingImport; const txt = j.enc ? await decrypt(j, d.pw || '') : JSON.stringify(j); const obj = JSON.parse(txt); if (obj.kind === 'photos') await restorePhotos(obj); else await applyImport(obj); } catch (e) { toast('Wrong password or damaged file'); } },
  unlock: async d => { const S = DB.settings, until = +localStorage.getItem('cc_until') || 0; if (Date.now() < until) return $('#lockmsg').textContent = 'Too many tries. Wait ' + Math.ceil((until - Date.now()) / 1000) + 's'; const h = await hashPin(d.pin, S.pinSalt); if (h.hash === S.pinHash) { localStorage.removeItem('cc_fail'); $('#lock').classList.add('hide'); $('#lock').innerHTML = ''; } else { const n = (+localStorage.getItem('cc_fail') || 0) + 1; localStorage.setItem('cc_fail', n); if (n >= 5) localStorage.setItem('cc_until', Date.now() + 30000 * (n - 4)); $('#lockmsg').textContent = 'Wrong PIN'; } }
};

/* ---------- crypto: PIN hash and encrypted backups (Web Crypto, no libraries) ---------- */
const enc = s => new TextEncoder().encode(s);
const b64e = u => btoa(String.fromCharCode(...u));
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function hashPin(pin, saltB64) {
  const salt = saltB64 ? b64d(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const k = await crypto.subtle.importKey('raw', enc(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 200000 }, k, 256);
  return { hash: b64e(new Uint8Array(bits)), salt: b64e(salt) };
}
async function aesKey(pw, salt) { const k = await crypto.subtle.importKey('raw', enc(pw), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 250000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function encrypt(text, pw) { const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(pw, salt), enc(text)); return { app: 'cc-baker', enc: 1, salt: b64e(salt), iv: b64e(iv), data: b64e(new Uint8Array(ct)) }; }
async function decrypt(j, pw) { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(j.iv) }, await aesKey(pw, b64d(j.salt)), b64d(j.data)); return new TextDecoder().decode(pt); }
/* ---------- monthly backup file: creamycheers_<Month>_<Year>.json ---------- */
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthLabel = k => { const [y, m] = String(k).split('-').map(Number); return MONTH_NAMES[m - 1] ? MONTH_NAMES[m - 1] + ' ' + y : ''; };
const monthlyName = k => 'creamycheers_' + monthLabel(k).replace(' ', '_') + '.json';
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
const monthlyBlob = (k, pw) => sealed({ app: 'cc-baker', v: 1, at: new Date().toISOString(), month: k, data: noKey() }, pw, { month: k });
const photosBlob = (k, pw, photos) => sealed({ app: 'cc-baker', v: 1, kind: 'photos', at: new Date().toISOString(), month: k, photos }, pw, { month: k, kind: 'photos' });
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
  const keep = DB.settings.sign; DB = { ...defaults(), ...d, settings: { ...defaults().settings, ...d.settings } }; if (keep) DB.settings.sign = keep; save(); closeSheet(); render(); toast('Backup restored');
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
acts.calone = d => { const o = DB.orders.find(x => x.id === d.id); if (o) { download('cc-order-' + o.delivery + '.ics', makeIcs([o])); toast('Open the downloaded file to add it to your calendar'); } };
acts.calall = () => { const r = reminders(), l = [...r.overdue, ...r.today, ...r.tomorrow]; if (l.length) { download('cc-upcoming-orders.ics', makeIcs(l)); toast('Open the downloaded file to add them to your calendar'); } };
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
  DB.settings.remDay = day; DB.settings.remTime = time; save(); download('creamycheers-monthly-backup-reminder.ics', monthlyIcs(day, time)); closeSheet(); render(true); toast('Open the downloaded file to add the reminder to your calendar');
};
forms.review = d => { const o = DB.orders.find(x => x.id === $('form[data-form=review]').dataset.id); if (!o) return; o.review = { stars: Math.min(5, Math.max(1, Math.round(num(d.stars)) || 5)), text: (d.text || '').trim(), imp: (d.imp || '').trim(), pub: !!d.pub, date: (o.review && o.review.date) || today() }; save(); closeSheet(); render(true); toast('Review saved'); };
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


/* ---------- customer order link: the customer fills a web form, WhatsApp carries it, the baker's signature locks it ---------- */
const b64u = o => btoa(String.fromCharCode(...(o instanceof ArrayBuffer ? new Uint8Array(o) : new TextEncoder().encode(JSON.stringify(o))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const ORDER_URL = 'https://pythonbiswa.github.io/whatsapp-cake-order/';
const orderBase = () => { const u = String(DB.settings.orderUrl || ORDER_URL).trim(); return /^https:\/\/[^\s#]+$/.test(u) ? u : ORDER_URL; };
const newRef = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(4)); return 'CC-' + [...r].map(x => a[x % a.length]).join(''); };
const DEF_MENU = { fl: 'Chocolate Truffle, 700\nBlack Forest, 650\nRed Velvet, 750\nButterscotch, 650\nPineapple, 600\nFresh Fruit, 800', wt: '0.5, 1, 1.5, 2, 3', sh: 'Round, Heart, Square', lead: 2 };
const menuOf = () => ({ ...DEF_MENU, ...(DB.settings.menu || {}) });
function menuCfg(pub) {
  const m = menuOf(), list = (t, n) => String(t).split(/[\n,]+/).map(x => x.trim()).filter(Boolean).slice(0, n);
  const fl = String(m.fl).split('\n').map(l => { const i = l.lastIndexOf(','), nm = i < 0 ? l.trim() : l.slice(0, i).trim(); return nm ? { n: clip(nm, 40), p: Math.max(0, Math.round(num(i < 0 ? 0 : l.slice(i + 1)))) } : null; }).filter(Boolean).slice(0, 30);
  return { v: 1, shop: clip(DB.settings.shop, 60) || 'CreamyCheers', wa: waNum(DB.settings.phone), pub: { x: pub.x, y: pub.y }, fl, wt: list(m.wt, 12).map(num).filter(x => x > 0 && x <= 50), sh: list(m.sh, 12).map(x => clip(x, 24)), lead: Math.max(0, Math.min(30, Math.round(num(m.lead)))) };
}
async function ensureKey() {
  const S = DB.settings; if (S.sign && S.sign.d) return S.sign;
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), j = await crypto.subtle.exportKey('jwk', kp.privateKey);
  S.sign = { d: j.d, x: j.x, y: j.y }; save(); return S.sign;
}
const canon = o => JSON.stringify([o.ref, o.rev, o.nm, o.ph, o.fl, o.wt, o.sh, o.ms, o.dt, o.tm, o.ad, o.nt, o.pr, o.cc, o.cn, o.dc, 'final']);
async function signOrder(p) {
  const j = DB.settings.sign, key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: j.x, y: j.y, d: j.d, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(canon(p))));
}
function orderPayload(o, st) {
  const c = cust(o.custId);
  return { v: 1, ref: o.ref, st, rev: o.rev, nm: clip(c.name, 60), ph: clip(c.phone, 15), fl: clip(o.cake, 40), wt: num(o.weight) > 0 ? num(o.weight) : 1, sh: clip(o.shape, 24), ms: clip(o.msg, 60), dt: clip(o.delivery, 10), tm: clip(o.time, 5), ad: clip(o.address, 160), nt: clip(o.notes, 200), pr: Math.max(0, Math.round(num(o.price))), cc: Math.max(0, Math.round(num(o.cc))), cn: clip(o.cn, 80), dc: isPickup(o.address) ? 0 : Math.max(0, Math.round(num(o.dc))) };
}
function orderLinkCard(o) {
  const st = !o.ref ? 'Not sent to the customer yet' : `Order ${esc(o.ref)} · version ${o.rev || 0} · ${o.lock ? '🔒 Final, locked for the customer' : 'Draft, you and the customer can both change it'}`;
  return `<div class="card"><h3>💬 Customer order link</h3><div class="note">${st}</div><div class="btns">${o.lock
    ? `<button class="btn sec" data-act="olsend" data-id="${esc(o.id)}" data-k="final">Send confirmation again</button><button class="btn sec" data-act="olreopen" data-id="${esc(o.id)}">Reopen for changes</button>`
    : `<button class="btn sec" data-act="olsend" data-id="${esc(o.id)}" data-k="draft">Send to customer to check</button><button class="btn" data-act="olsend" data-id="${esc(o.id)}" data-k="final">Finalize and send</button>`}</div></div>`;
}
function pageOrderLink() {
  const m = menuOf(), S = DB.settings;
  const html = `<div class="card"><h3>Your cake menu</h3><p class="note">Customers get a link to a form with this menu. They fill it in and send it to you on WhatsApp. Nothing is stored on any server.</p>
    <form data-form="menu"><label>Flavours (one per line: name, price per kg)</label><textarea name="fl" rows="7" maxlength="1500">${esc(m.fl)}</textarea>
    <label>Customer page address (the separate order form site)</label><input name="ourl" maxlength="200" value="${esc(S.orderUrl || ORDER_URL)}">
    <div class="grid2"><div><label>Weights in kg (commas)</label><input name="wt" maxlength="80" value="${esc(m.wt)}"></div><div><label>Shapes (commas)</label><input name="sh" maxlength="120" value="${esc(m.sh)}"></div></div>
    <label>Days of notice you need</label><input type="number" name="lead" min="0" max="30" step="1" value="${esc(m.lead)}">
    ${S.phone ? '' : '<div class="note warn">Add your shop phone in Settings first. Customers send their order to that WhatsApp number.</div>'}
    <div class="btns"><button class="btn" type="submit">Save menu</button><button class="btn sec" type="button" data-act="olink">Get customer link</button></div></form></div>
  <div class="card"><h3>Got an order on WhatsApp?</h3><p class="note">Copy the customer's message, then paste it here. It becomes an order in your app.</p><div class="btns"><button class="btn" data-act="olpaste">Paste customer's order</button></div></div>
  <div class="card"><h3>How the lock works</h3><p class="note">When you press <b>Finalize and send</b>, the app signs the order with a secret key that stays on this phone. The customer's page checks the signature, shows "Confirmed", and switches the form off. If anyone edits a confirmed link, the page says it is not confirmed. The key is never put in backups or in links.</p></div>`;
  return { t: 'Customer order link', back: 'tools', html };
}
forms.menu = d => {
  DB.settings.menu = { fl: String(d.fl).replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').slice(0, 1500), wt: clip(d.wt, 80), sh: clip(d.sh, 120), lead: Math.max(0, Math.min(30, Math.round(num(d.lead)))) };
  const u = String(d.ourl || '').trim(); if (u && !/^https:\/\/[^\s#]+$/.test(u)) return toast('The page address must start with https://');
  DB.settings.orderUrl = u === ORDER_URL ? '' : u; save(); toast('Menu saved');
};
function shareSheet(title, note, msg, phone) {
  const href = 'https://wa.me/' + (phone ? esc(waNum(phone)) : '') + '?text=' + encodeURIComponent(msg);
  openSheet(`<h2>${esc(title)}</h2><p class="note">${esc(note)}</p><textarea id="olmsg" readonly rows="6">${esc(msg)}</textarea>
    <div class="btns"><a class="btn" target="_blank" rel="noopener noreferrer" href="${href}">Open WhatsApp</a><button class="btn sec" data-act="olcopy">Copy message</button><button class="btn sec" data-act="close">Close</button></div>
    <div class="note">WhatsApp opens on your tap; nothing is sent automatically.</div>`);
}
acts.olcopy = async () => { const t = $('#olmsg'); if (!t) return; try { await navigator.clipboard.writeText(t.value); toast('Copied'); } catch (e) { t.select(); toast('Press and hold to copy'); } };
acts.olink = async () => {
  if (!DB.settings.phone) return toast('Add your shop phone in Settings first');
  try { const k = await ensureKey(), link = orderBase() + '#c=' + b64u(menuCfg(k)); shareSheet('Customer order link', 'Send this to a customer. They open it, fill in the cake and send it back to you on WhatsApp.', `Hi! Order your ${DB.settings.shop} cake here. Choose the flavour, weight and date, then send it to us on WhatsApp:\n${link}`, ''); } catch (e) { toast('This phone cannot make the link'); }
};
acts.olsend = async d => {
  const o = DB.orders.find(x => x.id === d.id); if (!o) return; const c = cust(o.custId), fin = d.k === 'final';
  try {
    const k = await ensureKey(); if (!o.ref) o.ref = newRef(); o.rev = (o.rev || 0) + 1;
    const p = orderPayload(o, fin ? 'final' : 'draft'); if (fin) { p.sig = await signOrder(p); o.lock = true; if (o.status === 'new') o.status = 'confirmed'; } else o.lock = false;
    save(); render(true);
    const link = orderBase() + '#c=' + b64u(menuCfg(k)) + '&o=' + b64u(p), line = `${o.cake}, ${o.weight} kg · ${fdate(o.delivery)}${o.time ? ' ' + ftime(o.time) : ''}${tot(o) ? ' · ₹' + Math.round(tot(o)) : ''}`;
    const msg = fin ? `Hi ${c.name}, your cake order ${o.ref} is confirmed (final).\n${line}\nSee it here:\n${link}` : `Hi ${c.name}, here is your cake order ${o.ref} (version ${o.rev}, not final).\n${line}\nPlease check it. You can change it and send it back:\n${link}`;
    shareSheet(fin ? 'Order is final' : 'Send to customer', fin ? 'The customer can see this order but cannot change it.' : 'The customer can check it and change it.', msg, c.phone);
  } catch (e) { toast('Could not make the link on this phone'); }
};
acts.olreopen = d => { const o = DB.orders.find(x => x.id === d.id); if (o) { o.lock = false; save(); render(true); toast('Reopened. The customer can change it again once you send it.'); } };
acts.olpaste = () => openSheet(`<h2>Paste customer's order</h2><form data-form="olpaste"><textarea name="txt" rows="8" maxlength="6000" required placeholder="Paste the WhatsApp message here"></textarea><div class="btns"><button class="btn" type="submit">Add order</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`);
forms.olpaste = d => {
  const m = /[#&]o=([A-Za-z0-9_-]{10,4000})/.exec(String(d.txt)); let p;
  try { p = JSON.parse(new TextDecoder().decode(unb64(m[1]))); } catch (e) { return toast('No order found in that message'); }
  if (!p || p.v !== 1 || !/^CC-[A-Z0-9]{4,6}$/.test(String(p.ref))) return toast('No order found in that message');
  if (p.st === 'final') return toast('That is a final order, not a customer request');
  const f = { ref: p.ref, rev: Math.max(0, Math.min(999, Math.round(num(p.rev)))), nm: clip(p.nm, 60), ph: clip(p.ph, 15), fl: clip(p.fl, 40), wt: num(p.wt) > 0 ? num(p.wt) : 1, sh: clip(p.sh, 24), ms: clip(p.ms, 60), dt: clip(p.dt, 10), tm: clip(p.tm, 5), ad: clip(p.ad, 160), nt: clip(p.nt, 200), pr: Math.max(0, Math.round(num(p.pr))) };
  if (!f.nm || !/^\d{4}-\d{2}-\d{2}$/.test(f.dt)) return toast('That order is incomplete');
  let o = DB.orders.find(x => x.ref === f.ref);
  if (o && o.lock) return toast('That order is final. Reopen it first if the customer wants a change.');
  if (o && f.rev <= (o.rev || 0)) return toast('That is an older version of the order');
  const phone = f.ph, dg = p => String(p || '').replace(/\D/g, '').slice(-10), pd = dg(phone);
  let c = o ? DB.customers.find(x => x.id === o.custId) : ((pd.length === 10 && DB.customers.find(x => dg(x.phone) === pd)) || DB.customers.find(x => x.name.toLowerCase() === f.nm.toLowerCase() && (!pd || !dg(x.phone) || dg(x.phone) === pd)));
  if (!c) { c = { id: uid(), name: f.nm, phone, address: f.ad }; DB.customers.push(c); } else if (phone && !c.phone) c.phone = phone;
  const base = { custId: c.id, cake: f.fl, shape: f.sh, weight: f.wt, delivery: f.dt, time: f.tm || '17:00', address: f.ad, msg: f.ms, notes: f.nt, ref: f.ref, rev: f.rev, lock: false };
  if (o) Object.assign(o, base); else { o = { id: uid(), status: 'new', pay: [], details: '', price: 0, cc: 0, cn: '', dc: 0, date: today(), ...base }; DB.orders.push(o); }
  save(); closeSheet(); location.hash = '#/order/' + o.id; render(); toast(o.rev > 1 ? 'Order updated from the customer' : 'Order added. Add the price and any customization charges.');
};

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-go],[data-act]'); if (!t) return;
  if (t.dataset.go) { location.hash = '#/' + t.dataset.go; return; }
  const a = acts[t.dataset.act]; if (a) a(t.dataset, t, e);
});
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target, h = forms[f.dataset.form]; if (h) h(Object.fromEntries(new FormData(f)), f); });
document.addEventListener('input', e => {
  const id = e.target.id;
  if (id === 'imgQ') $('#imgQv').textContent = e.target.value;
  if (id === 'vS' || id === 'vE') { $('#' + (id === 'vS' ? 'vSv' : 'vEv')).textContent = (+e.target.value).toFixed(1); const v = $('#vid'); if (v && id === 'vS') v.currentTime = +e.target.value; }
});
document.addEventListener('change', async e => {
  const id = e.target.id, f = e.target.files;
  if (id === 'imgFiles') { ui.imgFiles = [...f].slice(0, 60); $('#imgCount').textContent = ui.imgFiles.length + ' selected'; }
  if (id === 'notePhotoIn' && f[0]) { try { const b = await createImageBitmap(f[0]), s = Math.min(1, 900 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); ui.notePhoto = c.toDataURL('image/jpeg', 0.72); $('#notePhotoPrev').innerHTML = `<img class="photo" alt="Reference" src="${ui.notePhoto}">`; } catch (err) { toast('Could not read that photo'); } }
  if (id === 'afterIn' && f.length) {
    const o = DB.orders.find(x => x.id === ui.id); if (!o) return; o.after = o.after || []; let n = 0;
    for (const file of [...f].slice(0, 6)) { if (o.after.length >= 6) { toast('Up to 6 finished photos per order'); break; } try { const b = await shrink(file, 1000, 0.8), pid = uid(); await pput(pid, b); o.after.push(pid); n++; } catch (err) { toast('Skipped a photo that could not be read'); } }
    e.target.value = ''; if (n) { save(); render(true); toast(n + ' photo' + (n > 1 ? 's' : '') + ' added'); }
  }
  if (id === 'vidFile' && f[0]) { const v = $('#vid'); if (ui.vidUrl) URL.revokeObjectURL(ui.vidUrl); ui.vidUrl = URL.createObjectURL(f[0]); v.src = ui.vidUrl; v.classList.remove('hide'); $('#vidTools').classList.remove('hide'); v.onloadedmetadata = () => { const d = Math.floor(v.duration * 10) / 10; ['vS', 'vE'].forEach(k => { $('#' + k).max = d; }); $('#vS').value = 0; $('#vE').value = d; $('#vSv').textContent = '0.0'; $('#vEv').textContent = d.toFixed(1); }; }
  if (id === 'impFile' && f[0]) { try { const j = JSON.parse(await f[0].text()); if (j.app !== 'cc-baker') throw new Error('bad'); ui.pendingImport = j; openSheet(`<h2>${j.kind === 'photos' ? 'Restore photos' : 'Restore backup'}</h2><p class="mut">${j.kind === 'photos' ? 'This adds the photos to this phone. Nothing else changes. Restore the data file first.' : 'This replaces everything on this phone.'}${j.enc ? ' Enter the backup password.' : ''}</p><form data-form="restore">${j.enc ? '<label>Password</label><input name="pw" type="password" autocomplete="off">' : ''}<div class="btns"><button class="btn red" type="submit">Restore</button><button class="btn sec" type="button" data-act="close">Cancel</button></div></form>`); } catch (err) { toast('That is not a CreamyCheers backup'); } e.target.value = ''; }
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
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CreamyCheers//Baker//EN', 'CALSCALE:GREGORIAN'], stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  orders.forEach(o => {
    const [h, m] = (o.time || '17:00').split(':').map(Number), [y, mo, d] = o.delivery.split('-').map(Number), s = new Date(y, mo - 1, d, h, m), e = new Date(y, mo - 1, d, h, m + 60);
    L.push('BEGIN:VEVENT', 'UID:' + o.id + '@creamycheers', 'DTSTAMP:' + stamp, 'DTSTART:' + icsT(s), 'DTEND:' + icsT(e), 'SUMMARY:' + icsEsc('Deliver ' + o.cake + ' ' + o.weight + ' kg to ' + cust(o.custId).name), 'DESCRIPTION:' + icsEsc(o.details || 'CreamyCheers order'),
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:Cake delivery tomorrow', 'END:VALARM', 'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Cake delivery in 2 hours', 'END:VALARM', 'END:VEVENT');
  });
  L.push('END:VCALENDAR'); return new Blob([L.join('\r\n')], { type: 'text/calendar' });
}
const ordinal = n => { n = +n; return n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'); };
function monthlyIcs(day, time) {
  const t = new Date(), [hh, mm] = time.split(':').map(Number), stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  let first = new Date(t.getFullYear(), t.getMonth(), day, hh, mm); if (first <= t) first = new Date(t.getFullYear(), t.getMonth() + 1, day, hh, mm);
  const title = 'Save CreamyCheers monthly backup';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CreamyCheers//Baker//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', 'UID:cc-monthly-backup@creamycheers', 'DTSTAMP:' + stamp, 'DTSTART:' + icsT(first), 'DTEND:' + icsT(new Date(first.getTime() + 15 * 60000)), 'RRULE:FREQ=MONTHLY;BYMONTHDAY=' + day, 'SUMMARY:' + icsEsc(title),
    'DESCRIPTION:' + icsEsc('Open CreamyCheers, tap Save file on the Monthly backup card, then Send to laptop. On the laptop, open the dashboard and add both files.'), 'BEGIN:VALARM', 'TRIGGER:PT0S', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(title), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  return new Blob([L.join('\r\n')], { type: 'text/calendar' });
}
const nextOccasion = ds => { const [, m, d] = ds.split('-').map(Number), now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()); let n = new Date(now.getFullYear(), m - 1, d); if (n < t0) n = new Date(now.getFullYear() + 1, m - 1, d); return Math.round((n - t0) / 864e5); };
function suggestions() {
  const sent = DB.settings.out || {}, out = [];
  DB.customers.forEach(c => {
    const os = DB.orders.filter(o => o.custId === c.id && live(o) && o.delivery); if (!os.length || !c.phone) return;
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
  g.addColorStop(0, '#5b1fa0'); g.addColorStop(1, '#e0489a'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
  x.font = 'bold 66px sans-serif'; x.fillText(F.head || 'New cake ideas', 540, 100, 980); x.font = '38px sans-serif'; x.fillText(DB.settings.shop || 'CreamyCheers', 540, 170, 980);
  const n = F.items.length, cols = n === 1 ? 1 : 2, rows = Math.ceil(n / cols), gap = 24, tw = (980 - (cols - 1) * gap) / cols, th = (860 - (rows - 1) * gap) / rows;
  for (let i = 0; i < n; i++) {
    let px = 50 + (i % cols) * (tw + gap); const py = 240 + Math.floor(i / cols) * (th + gap), ph = th - 120; if (cols === 2 && n % 2 === 1 && i === n - 1) px = 50 + (980 - tw) / 2;
    x.save(); rr(x, px, py, tw, th, 28); x.clip(); x.fillStyle = '#fff'; x.fillRect(px, py, tw, th);
    if (files[i] && files[i].size) { const b = await createImageBitmap(files[i]), s = Math.max(tw / b.width, ph / b.height); x.save(); x.beginPath(); x.rect(px, py, tw, ph); x.clip(); x.drawImage(b, px + (tw - b.width * s) / 2, py + (ph - b.height * s) / 2, b.width * s, b.height * s); x.restore(); }
    else { const t = x.createLinearGradient(px, py, px + tw, py + ph); t.addColorStop(0, '#f1e3ff'); t.addColorStop(1, '#ffd1ea'); x.fillStyle = t; x.fillRect(px, py, tw, ph); x.font = Math.round(Math.min(tw, ph) * 0.4) + 'px sans-serif'; x.fillText('🎂', px + tw / 2, py + ph / 2); }
    x.fillStyle = '#2a0f3c'; x.font = 'bold 36px sans-serif'; x.fillText(F.items[i].n, px + tw / 2, py + th - 72, tw - 30); x.fillStyle = '#c2307f'; x.font = 'bold 32px sans-serif'; x.fillText(F.items[i].p, px + tw / 2, py + th - 28, tw - 30); x.restore();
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
    ${[5, 4, 3, 2, 1].map(n => { const k = rs.filter(o => o.review.stars === n).length; return `<div class="rank"><div class="row"><span>${n} ★</span><small>${k}</small></div>${bar(rs.length ? k / rs.length * 100 : 0)}</div>`; }).join('')}</div>
  <div class="card"><h3>Waiting for feedback</h3>${waiting.map(o => `<div class="item" data-go="order/${esc(o.id)}"><div><b>${esc(cust(o.custId).name)}</b><small>${esc(o.cake)} · ${fdate(o.delivery)}</small></div><small>Ask ›</small></div>`).join('') || '<div class="empty">Every delivered order has feedback.</div>'}</div>
  <div class="card"><h3>All reviews</h3>${rs.map(o => `<div class="item" data-go="order/${esc(o.id)}"><div><b>${esc(cust(o.custId).name)} · ${esc(o.cake)}</b><div class="stars" role="img" aria-label="${o.review.stars} out of 5 stars">${stars(o.review.stars)}</div><small>${esc(o.review.text) || 'No comment'}</small>${o.review.imp ? `<small>To improve: ${esc(o.review.imp)}</small>` : ''}</div><small>${fdate(o.review.date)}</small></div>`).join('') || '<div class="empty">No reviews yet. Open a delivered order and tap Ask for review.</div>'}</div>`;
  return { t: 'Reviews', back: 'tools', html };
}
function reviewSheet(o) {
  const v = o.review || { stars: 5, text: '', imp: '', pub: false };
  openSheet(`<h2>Customer review</h2><form data-form="review" data-id="${esc(o.id)}"><label>Rating</label><select name="stars">${[5, 4, 3, 2, 1].map(n => `<option value="${n}"${v.stars === n ? ' selected' : ''}>${stars(n)} (${n})</option>`).join('')}</select>
    <label>What did the customer say?</label><textarea name="text" rows="4" maxlength="500">${esc(v.text)}</textarea>
    <label>Note to self: what to improve</label><textarea name="imp" rows="2" maxlength="300">${esc(v.imp)}</textarea>
    <label class="chk"><input type="checkbox" name="pub"${v.pub ? ' checked' : ''}> The customer is OK with me posting this</label>
    <div class="btns"><button class="btn" type="submit">Save</button>${o.review ? `<button class="btn red" type="button" data-act="delreview" data-id="${esc(o.id)}">Remove</button>` : '<button class="btn sec" type="button" data-act="close">Cancel</button>'}</div></form>`);
}
function wrapLines(x, t, maxW) { const out = []; let line = ''; for (const w of t.split(/\s+/)) { const tt = line ? line + ' ' + w : w; if (x.measureText(tt).width > maxW && line) { out.push(line); line = w; } else line = tt; } if (line) out.push(line); return out; }
function makeCard(o) {
  const c = document.createElement('canvas'); c.width = c.height = 1080; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 1080, 1080);
  g.addColorStop(0, '#5b1fa0'); g.addColorStop(1, '#e0489a'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1080); x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#fff'; x.font = 'bold 64px sans-serif'; x.fillText(DB.settings.shop || 'CreamyCheers', 540, 110, 980);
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
function pdb() { return new Promise((ok, no) => { const r = indexedDB.open('cc_photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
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
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#5b1fa0'); g.addColorStop(1, '#e0489a'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
  x.font = 'bold 76px sans-serif'; x.fillText(DB.settings.shop || 'CreamyCheers', W / 2, 90, W - 100);
  x.font = '40px sans-serif'; x.fillText(o.cake + ' · Before & After', W / 2, 160, W - 100);
  const pw = 480, ph = 760, y = 220;
  [[r, 50], [a, 550]].forEach(([im, px]) => { x.save(); rr(x, px, y, pw, ph, 28); x.clip(); const s = Math.max(pw / im.width, ph / im.height), w = im.width * s, h = im.height * s; x.drawImage(im, px + (pw - w) / 2, y + (ph - h) / 2, w, h); x.restore(); });
  x.beginPath(); x.arc(W / 2, y + ph / 2, 38, 0, 7); x.fillStyle = '#fff'; x.fill(); x.fillStyle = '#7a2fc0'; x.font = 'bold 48px sans-serif'; x.fillText('→', W / 2, y + ph / 2 + 3);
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
}

/* ---------- lock screen ---------- */
function showLock() {
  if (!DB.settings.pinHash) return;
  $('#lock').innerHTML = `<div class="lockbox"><div class="logo">🎂</div><h2>CreamyCheers Baker</h2><p class="mut">Enter your PIN</p><form data-form="unlock"><input name="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="6" required aria-label="PIN"><div class="btns one"><button class="btn" type="submit">Unlock</button></div></form><p id="lockmsg" class="out"></p></div>`;
  $('#lock').classList.remove('hide');
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else if (DB.settings.pinHash && hiddenAt && Date.now() - hiddenAt > 60000) showLock(); });

window.addEventListener('hashchange', route);
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { /* offline mode unavailable */ });
/* opening screen: the CreamyCheers badge, tap to skip or it fades after 3 seconds */
const sp = $('#splash');
if (sp) { const hide = () => { sp.classList.add('fade'); setTimeout(() => sp.remove(), 600); }; sp.addEventListener('click', hide); setTimeout(hide, 3000); }
showLock(); route();
{ const r = reminders(), n = r.today.length + r.overdue.length; if (n) setTimeout(() => toast(r.today.length ? `You have ${r.today.length} deliver${r.today.length > 1 ? 'ies' : 'y'} today` : `${n} order${n > 1 ? 's are' : ' is'} late`), 3500); }
})();
