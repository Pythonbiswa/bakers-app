'use strict';
/* CreamyCheers customer order page. Static page: no server, no storage, no network.
   Everything (shop menu, the order, the baker's signature) travels inside the link after the #.
   It only opens WhatsApp when the customer taps the button. */
(() => {
const $ = s => document.querySelector(s);
const T = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); }
  kids.flat().forEach(c => { if (c != null) e.append(c); }); return e;
};
const enc = o => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const dec = s => JSON.parse(new TextDecoder().decode(unb(s)));
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

function cleanCfg(c) {
  if (!c || c.v !== 1) return null;
  const wa = String(c.wa || '').replace(/\D/g, ''), p = c.pub || {};
  if (wa.length < 10 || wa.length > 15 || !/^[A-Za-z0-9_-]{43}$/.test(p.x || '') || !/^[A-Za-z0-9_-]{43}$/.test(p.y || '')) return null;
  const list = (a, n, f) => (Array.isArray(a) ? a : []).slice(0, n).map(f).filter(x => x !== null);
  const cfg = { shop: str(c.shop, 60) || 'Cake shop', wa, pub: { x: p.x, y: p.y },
    fl: list(c.fl, 30, x => x && str(x.n, 40) ? { n: str(x.n, 40), p: Math.max(0, Math.min(99999, +x.p || 0)) } : null),
    wt: list(c.wt, 12, x => +x > 0 && +x <= 50 ? +x : null), sh: list(c.sh, 12, x => str(x, 24) || null), lead: Math.max(0, Math.min(30, Math.round(+c.lead || 0))) };
  return cfg.fl.length && cfg.wt.length ? cfg : null;
}
function cleanOrd(o) {
  if (!o || o.v !== 1) return null;
  const ref = str(o.ref, 8); if (!/^CC-[A-Z0-9]{4,6}$/.test(ref)) return null;
  return { v: 1, ref, st: o.st === 'final' ? 'final' : 'draft', rev: Math.max(0, Math.min(999, Math.round(+o.rev || 0))), nm: str(o.nm, 60), ph: str(o.ph, 15), fl: str(o.fl, 40), wt: +o.wt > 0 ? +o.wt : 1, sh: str(o.sh, 24), ms: str(o.ms, 60), dt: str(o.dt, 10), tm: str(o.tm, 5), ad: str(o.ad, 160), nt: str(o.nt, 200), pr: Math.max(0, Math.round(+o.pr || 0)), cc: Math.max(0, Math.round(+o.cc || 0)), cn: str(o.cn, 80), sig: str(o.sig, 100) };
}
const canon = o => JSON.stringify([o.ref, o.rev, o.nm, o.ph, o.fl, o.wt, o.sh, o.ms, o.dt, o.tm, o.ad, o.nt, o.pr, o.cc, o.cn, 'final']);
async function verify(o, pub) {
  try {
    if (!o.sig) return false;
    const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb(o.sig), new TextEncoder().encode(canon(o)));
  } catch (e) { return false; }
}

const hp = new URLSearchParams(location.hash.slice(1));
let cfg = null, ord = null;
try { cfg = cleanCfg(dec(hp.get('c') || '')); } catch (e) { cfg = null; }
try { if (hp.get('o')) ord = cleanOrd(dec(hp.get('o'))); } catch (e) { ord = null; }
const m = $('#m');

function bad() {
  m.replaceChildren(T('div', { class: 'card' }, T('h3', { text: 'This link is not valid' }), T('p', { text: 'Ask the shop to send you a new order link on WhatsApp.' }), T('p', { class: 'fine', text: 'Nothing was sent anywhere. This page keeps nothing.' })));
}
function row(k, v) { return [T('dt', { text: k }), T('dd', { text: v })]; }
const waUrl = (num, text) => 'https://wa.me/' + num + '?text=' + encodeURIComponent(text);
const nice = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
const clock = t => { if (!/^\d{2}:\d{2}$/.test(t || '')) return ''; const [h, mi] = t.split(':').map(Number); return ((h + 11) % 12 + 1) + ':' + pad(mi) + (h >= 12 ? ' PM' : ' AM'); };
const self = () => location.origin + location.pathname;
const refId = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(4)); return 'CC-' + [...r].map(x => a[x % a.length]).join(''); };

async function main() {
  if (!cfg) return bad();
  $('#shop').textContent = cfg.shop; $('#sub').textContent = 'Custom cake order · replies on WhatsApp +' + cfg.wa;
  let finalOk = false, finalBad = false;
  if (ord && ord.st === 'final') { finalOk = await verify(ord, cfg.pub); finalBad = !finalOk; }
  if (finalOk) return showFinal();
  showForm(finalBad);
}

function showFinal() {
  const c = cfg, o = ord;
  m.replaceChildren(
    T('div', { class: 'banner ok', text: 'Confirmed by ' + c.shop + '. This order is final and cannot be changed here.' }),
    T('div', { class: 'card' }, T('h3', { text: 'Order ' + o.ref + ' · version ' + o.rev }),
      T('dl', { class: 'kv' }, row('Name', o.nm), row('Cake', o.fl + ', ' + o.wt + ' kg' + (o.sh ? ', ' + o.sh : '')), o.ms ? row('Message on cake', o.ms) : [], row('Delivery', nice(o.dt) + (o.tm ? ' at ' + clock(o.tm) : '')), o.ad ? row('Address', o.ad) : [], o.nt ? row('Notes', o.nt) : [], o.pr ? row('Cake price', inr(o.pr)) : [], o.cc ? row('Customization charges', inr(o.cc) + (o.cn ? ' (' + o.cn + ')' : '')) : [], (o.pr || o.cc) ? row('Total', inr(o.pr + o.cc)) : [])),
    T('button', { class: 'btn wa', type: 'button', text: 'Message ' + c.shop + ' on WhatsApp', onclick: () => { location.href = waUrl(c.wa, 'Hi, this is ' + (o.nm || 'a customer') + '. I confirm cake order ' + o.ref + '. Thank you!'); } }),
    T('p', { class: 'fine', text: 'To change anything, message the shop. Only the shop can reopen a confirmed order.' }));
}

function showForm(finalBad) {
  const c = cfg, o = ord || {}, today = new Date(), min = new Date(today.getFullYear(), today.getMonth(), today.getDate() + c.lead);
  const mk = (id, label, el) => [T('label', { for: id, text: label }), el];
  const inp = (id, type, val, extra) => T('input', { id, type, value: val || '', ...(extra || {}) });
  const sel = (id, opts, val) => { if (val && !opts.some(x => String(x.v) === String(val))) opts = [{ v: val, t: String(val) + (id === 'wt' ? ' kg' : '') }, ...opts]; const s = T('select', { id }); opts.forEach(x => { const op = T('option', { value: x.v, text: x.t }); if (String(x.v) === String(val)) op.selected = true; s.append(op); }); return s; };
  const fl = sel('fl', c.fl.map(x => ({ v: x.n, t: x.n + (x.p ? ' · from ' + inr(x.p) + '/kg' : '') })), o.fl), wt = sel('wt', c.wt.map(x => ({ v: x, t: x + ' kg' })), o.wt || c.wt[0]);
  const sh = c.sh.length ? sel('sh', c.sh.map(x => ({ v: x, t: x })), o.sh) : null;
  const err = T('p', { class: 'err', id: 'err', role: 'alert' });
  const f = { nm: inp('nm', 'text', o.nm, { maxlength: 60, autocomplete: 'name' }), ph: inp('ph', 'tel', o.ph, { maxlength: 15, inputmode: 'tel', autocomplete: 'tel' }), ms: inp('ms', 'text', o.ms, { maxlength: 60 }), dt: inp('dt', 'date', o.dt, { min: iso(min) }), tm: inp('tm', 'time', o.tm || '17:00'), ad: inp('ad', 'text', o.ad, { maxlength: 160 }), nt: T('textarea', { id: 'nt', rows: 3, maxlength: 200 }) };
  f.nt.value = o.nt || '';
  const send = () => {
    const nm = str(f.nm.value, 60), ph = str(f.ph.value, 15).replace(/[^\d+ ]/g, ''), dt = f.dt.value, digits = ph.replace(/\D/g, '');
    if (!nm) return (err.textContent = 'Enter your name');
    if (digits && (digits.length < 10 || digits.length > 15)) return (err.textContent = 'Enter a 10 digit phone number, or leave it empty');
    if (!dt) return (err.textContent = 'Choose a delivery date');
    if (dt < iso(min)) return (err.textContent = c.lead ? 'The shop needs at least ' + c.lead + ' day' + (c.lead > 1 ? 's' : '') + ' notice. Choose a later date.' : 'Choose a date from today');
    err.textContent = '';
    const pay = { v: 1, ref: o.ref || refId(), st: 'draft', rev: (o.rev || 0) + 1, nm, ph, fl: fl.value, wt: +wt.value, sh: sh ? sh.value : '', ms: str(f.ms.value, 60), dt, tm: f.tm.value, ad: str(f.ad.value, 160), nt: str(f.nt.value, 200), pr: o.pr || 0, cc: o.cc || 0, cn: o.cn || '' };
    const link = self() + '#c=' + hp.get('c') + '&o=' + enc(pay);
    const lines = ['*Cake order ' + pay.ref + '* (version ' + pay.rev + ', not final)', 'Name: ' + nm, 'Cake: ' + pay.fl + ', ' + pay.wt + ' kg' + (pay.sh ? ', ' + pay.sh : ''), pay.ms && 'Message on cake: ' + pay.ms, 'Delivery: ' + nice(dt) + (pay.tm ? ' at ' + clock(pay.tm) : ''), pay.ad && 'Address: ' + pay.ad, pay.nt && 'Notes: ' + pay.nt, '', 'I will send my reference photo in this chat.', 'Check or change this order: ' + link].filter(x => x !== '' ? !!x : true);
    location.href = waUrl(c.wa, lines.join('\n'));
  };
  m.replaceChildren(
    finalBad ? T('div', { class: 'banner warn', text: 'This order was changed after ' + c.shop + ' confirmed it, so it is not confirmed. Ask the shop to send the confirmed link again.' }) : (o.ref ? T('div', { class: 'banner info', text: 'Order ' + o.ref + ' is still open. You and ' + c.shop + ' can both change it until the shop confirms it.' }) : T('div', { class: 'banner info', text: 'Fill in your cake. You will send it to ' + c.shop + ' on WhatsApp. They can change it, and you can too, until they confirm it.' })),
    T('div', { class: 'card' }, T('h3', { text: 'Your cake' }),
      mk('fl', 'Flavour', fl), mk('wt', 'Weight', wt), sh ? mk('sh', 'Shape', sh) : [], mk('ms', 'Message on the cake', f.ms)),
    T('div', { class: 'card' }, T('h3', { text: 'Customization charges' }), o.cc ? T('div', { class: 'est', text: inr(o.cc) + (o.cn ? ' · ' + o.cn : '') }) : T('div', { class: 'est', text: 'To be confirmed by ' + c.shop }), T('p', { class: 'fine', text: 'Extra charges for design, toppers, photo print and other changes. ' + c.shop + ' adds them after seeing your ideas. You cannot edit this.' })),
    T('div', { class: 'card' }, T('h3', { text: 'Delivery and contact' }),
      mk('nm', 'Your name', f.nm), mk('ph', 'Your phone (optional)', f.ph), T('div', { class: 'grid2' }, T('div', null, mk('dt', 'Delivery date', f.dt)), T('div', null, mk('tm', 'Time', f.tm))), mk('ad', 'Delivery address', f.ad), mk('nt', 'Notes and design ideas', f.nt)),
    err,
    T('button', { class: 'btn wa', type: 'button', text: 'Send to ' + c.shop + ' on WhatsApp', onclick: send }),
    T('p', { class: 'fine', text: 'WhatsApp opens with your order written in the message. Check it and press send. Then attach your reference photo in the same chat. Nothing is sent until you press send in WhatsApp. This page keeps nothing.' }));
}
main();
})();
