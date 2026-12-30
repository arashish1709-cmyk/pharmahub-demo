/* Barcodes, batch trails, supplier invoices, stores and transfers, legal registers */
Object.assign(NAMES, {stores:'Stores', registers:'Registers'});
const opt = (v, l, on) => `<option value="${v}" ${on ? 'selected' : ''}>${l}</option>`;
const table = (heads, rows, foot = '') => `<div class="tbl"><table><thead><tr>${heads.map(h => { const [c, t] = Array.isArray(h) ? h : ['', h]; return `<th class="${c}">${t}</th>`; }).join('')}</tr></thead><tbody>${rows.join('')}</tbody>${foot ? `<tfoot>${foot}</tfoot>` : ''}</table></div>`;
const hm = t => when(t), stamp = x => `${x.d === iso(NOW) ? 'Today' : fDate(x.d)}, ${hm(x.t)}`;

/* ---------- Barcodes ----------
   Sample codes start with 29, the range GS1 leaves for in-store use, so they can never be a real product. */
const ean = id => S.meds[id]?.code || inStore(id);
const checkDigit = s => String((10 - [...s].reduce((a, c, i) => a + c * (i % 2 ? 3 : 1), 0) % 10) % 10);
const inStore = id => { const s = '2900000' + String(10101 + id).padStart(5, '0'); return s + checkDigit(s); };
const gs1 = (id, b) => `(01)0${ean(id)}(17)${b.exp.slice(2).replace(/-/g, '')}(10)${b.no}`;
function barcode(code) {
  const L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'], R = L.map(x => [...x].map(c => 1 - c).join('')), G = R.map(x => [...x].reverse().join('')), d = [...code].map(Number);
  const bits = '101' + d.slice(1, 7).map((n, i) => ('LLGGLG'[i] === 'L' ? L : G)[n]).join('') + '01010' + d.slice(7).map(n => R[n]).join('') + '101';
  let x = 0, p = ''; bits.replace(/0+|1+/g, s => { if (s[0] === '1') p += `M${x} 0h${s.length}v44h-${s.length}z`; x += s.length; });
  return `<svg class="ean" viewBox="-9 -6 113 66" role="img" aria-label="Barcode ${code}"><rect x="-9" y="-6" width="113" height="66" rx="4" fill="#fff"/><path d="${p}" fill="#111"/><text x="47.5" y="55" text-anchor="middle" font-size="9" letter-spacing="1.6" fill="#111">${code}</text></svg>`;
}
/* Reads a plain 13-digit barcode, or the longer pack code that also carries batch and expiry */
function readCode(raw) {
  const s = String(raw).trim().replace(/^\](d2|C1|Q3|E0)/, '').replace(/\x1d/g, ''), g = s.match(/^\(?01\)?0?(\d{13})\(?17\)?(\d{6})\(?10\)?([\w-]+)$/), n = g ? g[1] : /^\d{13}$/.test(s) ? s : null;
  return n && {m:S.meds.find(m => ean(m.id) === n), exp:g ? `20${g[2].slice(0, 2)}-${g[2].slice(2, 4)}-${g[2].slice(4)}` : '', no:g ? g[3] : ''};
}
const isCode = s => !!readCode(s), readNo = raw => String(raw).replace(/^\(?01\)?0?(?=\d{13})/, '').match(/\d{13}/)?.[0] || '';
/* On the billing screen a scan adds to the bill. Anywhere else it opens the medicine or batch. */
function onScan(raw) {
  const r = readCode(raw), say = (t, bad) => { const e = $('#scanmsg'); if (e && dlg.open) { e.textContent = t; e.className = bad ? 'scanmsg bad' : 'scanmsg'; } else toast(t); };
  if (!r) return say('That is not a barcode this demo can read.', true);
  if (!r.m) { if (dlg.open && $('#scanmsg')) { say('No medicine here has that barcode. ', true); $('#scanmsg').insertAdjacentHTML('beforeend', `<button class="link" type="button" data-a="newmed" data-id="${readNo(raw)}">Add it</button>`); } else if (view === 'stock') medForm(null, {code:readNo(raw)}); else say('No medicine here has that barcode.', true); return; }
  const m = r.m;
  if (view !== 'bill') { if (r.no && S.meds[m.id].batches.some(b => b.no === r.no)) batchSheet(m.id, r.no); else medSheet(m.id); return; }
  if (r.exp && daysTo(r.exp) < 0) return say(`Stop. Batch ${r.no} of ${m.name} has expired. Not added.`, true);
  const l = S.cart.lines.find(x => x.id === m.id), a = avail(m), f = live(m)[0]; if (!a || (l && l.units >= a)) return say(`${m.name} is out of stock.`, true);
  add(m.id); say(r.no && f && f.no !== r.no ? `${m.name} added. Hand over batch ${f.no} first, it expires sooner.` : `${m.name} added to the bill`);
}
let cam = null; const stopCam = () => { if (!cam) return; clearInterval(cam.timer); cam.stream.getTracks().forEach(t => t.stop()); cam = null; };
function scanSheet() {
  const dead = S.meds.flatMap(m => m.batches.filter(b => b.units && daysTo(b.exp) < 0).map(b => ({m, b})))[0], two = S.meds.find(m => live(m).length > 1), picks = [22, 5, 17].map(id => ({m:med(id), code:ean(id), t:'Pack barcode'}));
  if (two) picks.push({m:two, code:gs1(two.id, live(two)[1]), t:`Pack code with batch ${live(two)[1].no}`}); if (dead) picks.push({m:dead.m, code:gs1(dead.m.id, dead.b), t:`Pack code, expired batch ${dead.b.no}`});
  sheet('Scan', view === 'bill' ? 'Each scan adds to the bill' : 'Opens the medicine or batch', `<label class="field in">${ic('scan')}<span class="sr">Barcode</span><input id="scanq" autocomplete="off" inputmode="numeric" placeholder="Scan now, or type the number"></label><p class="scanmsg" id="scanmsg" role="status">A USB or Bluetooth scanner also works from any screen.</p>
  <video id="camv" playsinline muted hidden></video><button class="btn" type="button" data-a="camera" id="cambtn">Use this device’s camera</button>
  <div><h3>No scanner nearby? Tap a sample pack</h3><div class="rows">${picks.map(p => `<button type="button" data-a="scantry" data-v="${esc(p.code)}">${glyph(p.m)}<span class="g"><b>${esc(p.m.name)}</b><small>${esc(p.t)}</small></span>${/^\d+$/.test(p.code) ? barcode(p.code) : ic('scan')}</button>`).join('')}</div></div>`, view === 'bill' ? '<button class="btn pri" type="button" data-a="close">Done</button>' : '');
  if (innerWidth > 760) $('#scanq').focus();
}
async function camera() {
  const say = t => { const e = $('#scanmsg'); if (e) { e.textContent = t; e.className = 'scanmsg bad'; } };
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices) return say('This browser cannot read barcodes with its camera. Use a scanner, or Chrome on Android.');
  try {
    const have = await BarcodeDetector.getSupportedFormats(), formats = ['ean_13', 'data_matrix', 'qr_code'].filter(f => have.includes(f)); if (!formats.length) return say('This device cannot read medicine barcodes.');
    const det = new BarcodeDetector({formats}), stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}}), v = $('#camv'); if (!v || !dlg.open) { stream.getTracks().forEach(t => t.stop()); return; }
    stopCam(); v.srcObject = stream; v.hidden = false; $('#cambtn').hidden = true; await v.play(); let last = '', at = 0;
    cam = {stream, timer:setInterval(async () => { try { const [c] = await det.detect(v); if (!c) return; const now = Date.now(); if (c.rawValue === last && now - at < 1800) return; last = c.rawValue; at = now; onScan(c.rawValue); } catch {} }, 220)};
  } catch { say('The camera did not open. Allow camera access for this page and try again.'); }
}
/* A hand scanner types very fast and ends with Enter. Catch that when no field is focused. */
let wedge = '', wedgeAt = 0;
document.addEventListener('keydown', e => {
  if (!sess || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.metaKey || e.ctrlKey) return; const now = performance.now(); if (now - wedgeAt > 80) wedge = ''; wedgeAt = now;
  if (e.key === 'Enter') { if (wedge.length > 11 && isCode(wedge)) { e.preventDefault(); e.stopImmediatePropagation(); onScan(wedge); } wedge = ''; } else if (e.key.length === 1) wedge += e.key;
}, true);

/* ---------- Add or edit a medicine ---------- */
const FORMS = [['tab', 'Tablet'], ['cap', 'Capsule'], ['syr', 'Syrup or liquid'], ['inj', 'Injection'], ['tube', 'Cream or gel'], ['pkt', 'Sachet or pack']], FORMC = {tab:['#eef0ea', '#eef0ea'], cap:['#5aa98c', '#f3f1e8'], syr:['#b8793a', '#f4f4f0'], inj:['#dfeaf2', '#5b86a8'], tube:['#6fb3a0', '#f6f6f6'], pkt:['#8fb7d9', '#f6f6f6']};
const pairs = l => l.map((x, i) => i % 2 ? '' : l[i + 1] ? `<div class="two">${x}${l[i + 1]}</div>` : x).join('');
const stripForm = f => f === 'tab' || f === 'cap', trade = () => S.mode === 'wholesale';
function medForm(id = null, pre = {}) {
  const m = id == null ? null : med(id), v = m ? {...m, code:m.code || ''} : {name:'', mol:'', form:'tab', pack:10, sch:'OTC', cat:'Pain & fever', rack:'', mrp:'', price:'', cost:'', min:10, sup:S.sups[0], hsn:'3004', code:'', ...pre};
  const F = (k, l, attr = '', val = v[k]) => `<label class="f" id="fm-${k}">${l}<input id="m-${k}" autocomplete="off" value="${esc(String(val))}" ${attr}></label>`, P = (k, l, opts) => `<label class="f">${l}<select id="m-${k}">${opts.map(([a, b]) => opt(esc(a), esc(b), a === v[k])).join('')}</select></label>`, num = 'inputmode="decimal"', n2 = x => x === '' ? '' : Math.round(x * 100) / 100;
  sheet(m ? 'Edit medicine' : 'Add medicine', 'GST follows the HSN code', `${F('name', 'Name and strength', 'placeholder="Example: Cefadroxil 500 mg"')}${F('mol', 'Salt', 'placeholder="Example: Cefadroxil"')}
  ${m ? '' : `<div class="two">${P('form', 'Type', FORMS)}${F('pack', 'Tablets in a strip', 'inputmode="numeric"')}</div>`}
  <div class="two">${P('sch', 'Schedule', [['OTC', 'None (OTC)'], ['H', 'Schedule H'], ['H1', 'Schedule H1'], ['X', 'Schedule X']])}${P('cat', 'Category', S.cats.map(c => [c, c]))}</div>
  ${pairs([F('mrp', 'MRP of one pack, ₹', num), trade() && F('price', 'Trade rate, ₹', num), F('cost', 'Purchase rate, ₹', num, n2(v.cost)), F('rack', 'Rack', 'placeholder="A1"'), F('min', 'Reorder below, packs', 'inputmode="numeric"'), P('sup', 'Supplier', S.sups.map(s => [s, s]))].filter(Boolean))}
  ${P('hsn', 'HSN code and GST', S.hsn.map(h => [h.code, `${h.code}, ${h.desc}, ${h.rate}%`]))}
  ${F('code', 'Barcode on the pack', 'inputmode="numeric" placeholder="Scan it, or leave empty for a new one"')}
  ${m ? '' : `<div><h3>Stock you have now</h3><p class="muted" style="margin-bottom:12px">Leave empty if none has arrived yet.</p><div class="three">${F('q', 'Packs', 'inputmode="numeric"', '')}${F('b', 'Batch', '', '')}${F('e', 'Expiry', 'type="month" placeholder="2028-06"', '')}</div></div>`}<p class="err" id="mederr" role="alert"></p>`,
  `<button class="btn pri big" type="button" data-a="savemed" data-id="${m ? id : ''}">${m ? 'Save changes' : view === 'bill' ? 'Save and add to bill' : 'Save medicine'}</button>${m ? `<button class="btn" type="button" data-a="delmed" data-id="${id}">${m.off ? 'Sell again' : 'Stop selling'}</button>` : ''}`);
  if (innerWidth > 760) $('#m-name').focus();
}
function saveMed(d) {
  const old = d.id === '' || d.id == null ? null : med(+d.id), g = k => ($('#m-' + k)?.value ?? '').trim(), n = k => { const s = g(k).replace(/[,₹\s]/g, ''); return s === '' ? NaN : Number(s); }, whole = x => Number.isInteger(x);
  const name = g('name').replace(/\s+/g, ' '), form = old ? old.form : g('form'), pack = old ? old.pack : stripForm(form) ? n('pack') : 1, mrp = n('mrp'), price = trade() ? n('price') : mrp, cost = n('cost'), min = n('min'), q = g('q') === '' ? 0 : n('q'), exp = g('e'), no = g('b').toUpperCase(); let code = g('code').replace(/\s/g, ''); if (/^\d{12}$/.test(code)) code = '0' + code;
  const twin = code && S.meds.find(m => m !== old && ean(m.id) === code), rate = trade() ? 'trade rate' : 'MRP';
  const bad = [
    ['name', !name, 'Enter the medicine’s name.'], ['name', S.meds.some(m => m !== old && m.name.toLowerCase() === name.toLowerCase()), `${name} is already in stock.`],
    ['pack', !(whole(pack) && pack >= 1 && pack <= 100), 'Enter how many are in a strip, 1 to 100.'], ['mrp', !(mrp > 0), 'Enter the MRP.'], ['price', !(price > 0), 'Enter the trade rate.'], ['price', price > mrp, 'The trade rate cannot be above the MRP.'],
    ['cost', !(cost > 0), 'Enter the purchase rate.'], ['cost', cost > price, `The purchase rate is above the ${rate}.`], ['rack', !g('rack'), 'Enter the rack, so staff can find it.'], ['min', !(whole(min) && min >= 0), 'Enter a whole number for the reorder level.'],
    ['code', code && !(/^\d{13}$/.test(code) && checkDigit(code.slice(0, 12)) === code[12]), 'That barcode is not right. Check all 13 digits.'], ['code', twin, `${twin?.name} already has that barcode.`],
    ['q', !(whole(q) && q >= 0), 'Enter whole packs.'], ['b', q && !no, 'Enter the batch number printed on the pack.'], ['q', !q && no, 'Enter how many packs of this batch you have.'],
    ['e', q && !/^\d{4}-(0[1-9]|1[0-2])$/.test(exp), 'Enter the expiry month.'], ['e', q && exp < iso(NOW).slice(0, 7), 'This batch has already expired.']
  ].find(x => x[1]);
  document.querySelectorAll('#sheet label.bad').forEach(x => x.classList.remove('bad'));
  if (bad) { $('#fm-' + bad[0]).classList.add('bad'); $('#mederr').textContent = bad[2]; $('#m-' + bad[0]).focus(); return; }
  keep(); const v = {name, mol:g('mol') || name, sch:g('sch'), cat:g('cat'), rack:g('rack').toUpperCase(), mrp, price, cost, min, sup:g('sup'), hsn:g('hsn'), code};
  if (old) { const ch = [['mrp', 'MRP'], ['price', 'Rate'], ['cost', 'Purchase rate'], ['rack', 'Rack'], ['sch', 'Schedule'], ['hsn', 'HSN']].filter(([k]) => old[k] !== v[k] && !(k === 'price' && !trade())).map(([k, l]) => `${l} ${old[k]} to ${v[k]}`).join(', '); Object.assign(old, v); shut(); draw(true); toast(`${name} updated${ch ? `: ${ch}` : ''}`, true); return; }
  const m = {id:S.meds.length, ...v, form, pack, sold:0, c1:FORMC[form][0], c2:FORMC[form][1], added:S.meds.length, batches:[]}; S.meds.push(m); S.sites.forEach(s => { if (!s.here) s.b[m.id] = []; });
  if (q) { const [y, mo] = exp.split('-').map(Number); m.batches.push({no, exp:iso(new Date(y, mo, 0)), units:q * pack}); logMove(m, no, q * pack, 'Opening stock', 'New medicine', 'Stock entry'); }
  shut(); if (view === 'bill') { ui.posQ = ''; draw(true); if (q) add(m.id); } else { Object.assign(ui, {stk:'meds', stockF:'all', stockQ:''}); if (view === 'stock') draw(true); else go('stock', true); }
  toast(view === 'bill' && q ? `${name} saved and added to the bill` : `${name} added${q ? '' : '. Order it to bring in stock'}`, true);
}
document.addEventListener('change', e => { if (e.target.id !== 'm-form') return; const on = stripForm(e.target.value); $('#fm-pack').hidden = !on; $('#fm-pack').firstChild.textContent = e.target.value === 'cap' ? 'Capsules in a strip' : 'Tablets in a strip'; });

/* ---------- Batches and movements ---------- */
const addBatch = (list, b) => { const x = list.find(y => y.no === b.no); if (x) x.units += b.units; else list.push({...b}); };
const moveQty = (m, u) => `${u > 0 ? '+' : '−'} ${qty(m, Math.abs(u))}`;
const newest = l => l.map((x, i) => [x, i]).sort((a, b) => a[0].d === b[0].d ? b[0].t - a[0].t || b[1] - a[1] : a[0].d < b[0].d ? 1 : -1).map(x => x[0]);
/* Works back from today's count, so the opening figure and every running balance agree with the shelf */
function trail(m, no) { const l = newest(S.log.filter(x => x.id === m.id && (!no || x.no === no))); let bal = m.batches.filter(b => !no || b.no === no).reduce((a, b) => a + b.units, 0); return {rows:l.map(x => { const r = {...x, bal}; bal -= x.u; return r; }), open:bal}; }
const stockHit = (m, no) => { const q = ui.stockQ.trim().toLowerCase(); return !q || [m.name, m.mol, m.rack, no, ean(m.id)].join(' ').toLowerCase().includes(q); };
function batchList() {
  const l = S.meds.flatMap(m => m.batches.filter(b => b.units && stockHit(m, b.no)).map(b => ({m, b}))).sort((a, b) => a.b.exp < b.b.exp ? -1 : 1); if (!l.length) return nil('search', 'No batch found', 'Try part of the batch number.');
  return `<header><h2>${plural(l.length, 'batch', 'batches')}, first to expire on top</h2>${csvBtn('stock')}</header>` + table(['Batch', 'Medicine', ['hide-s', 'Expires'], ['n', 'In stock']], l.map(({m, b}) => `<tr data-a="batch" data-id="${m.id}" data-v="${esc(b.no)}" tabindex="0"><td><b>${esc(b.no)}</b></td><td>${esc(m.name)}</td><td class="hide-s">${fExp(b.exp)} ${expTag(daysTo(b.exp))}</td><td class="n">${qty(m, b.units)}</td></tr>`));
}
function moveList() {
  const l = newest(S.log.filter(x => stockHit(med(x.id), x.no))); if (!l.length) return nil('search', 'No movement found', 'Try another name or batch.');
  return `<header><div><h2>Every change to stock</h2><p class="muted">A sale, delivery, return or transfer shows here the moment it happens</p></div>${csvBtn('moves')}</header>` + table(['Medicine', ['hide-s', 'Reason'], ['n', 'Change']], l.slice(0, 60).map(x => { const m = med(x.id); return `<tr data-a="batch" data-id="${m.id}" data-v="${esc(x.no)}" tabindex="0"><td><b>${esc(m.name)}</b><br><small class="muted">Batch ${esc(x.no)}, ${stamp(x)}</small></td><td class="hide-s">${x.why}, ${esc(x.ref)}<br><small class="muted">${esc(x.who)}</small></td><td class="n">${moveQty(m, x.u)}</td></tr>`; })) + (l.length > 60 ? `<p class="muted" style="margin-top:12px">Latest 60 of ${nf0.format(l.length)}. The CSV has all of them.</p>` : '');
}
function batchSheet(id, no) {
  const m = med(id), b = m.batches.find(x => x.no === no), t = trail(m, no), at = S.sites.map(s => ({s, u:s.here ? b?.units || 0 : (s.b[id].find(x => x.no === no)?.units || 0)})).filter(x => x.u), way = S.tr.filter(x => x.st === 2).flatMap(x => x.lines.filter(l => l.id === id).flatMap(l => l.b.filter(y => y.no === no).map(y => ({x, u:y.units})))), d = b ? daysTo(b.exp) : 1;
  sheet(`Batch ${esc(no)}`, esc(m.name), `<dl class="figs" style="grid-template-columns:repeat(2,1fr)"><div><dt>In stock here</dt><dd class="sm">${qty(m, b?.units || 0)}</dd></div><div><dt>Expires</dt><dd class="sm">${b ? fDate(b.exp, {month:'short', year:'numeric'}) : 'Sold out'}</dd></div></dl>${b && expTag(d) ? `<div>${expTag(d)}</div>` : ''}
  <div><h3>Where this batch is</h3><div class="rows">${at.map(x => `<div><span class="dot">${ic(x.s.kind === 'Store' ? 'store' : 'wholesale')}</span><span class="g"><b>${x.s.name}</b><small>${x.s.here ? 'You are here' : x.s.kind}</small></span><span class="r num">${qty(m, x.u)}</span></div>`).join('')}${way.map(({x, u}) => `<div><span class="dot amber">${ic('buy')}</span><span class="g"><b>On the way to ${S.sites[x.to].name}</b><small>Transfer ${x.no}</small></span><span class="r num">${qty(m, u)}</span></div>`).join('') || (at.length ? '' : '<p class="muted">None left anywhere.</p>')}</div></div>
  <div><h3>Trail</h3><div class="rows">${t.rows.slice(0, 14).map(x => `<div><span class="g"><b>${x.why}, ${esc(x.ref)}</b><small>${stamp(x)}, ${esc(x.who)}</small></span><span class="r num">${moveQty(m, x.u)}<small>${qty(m, x.bal)} left</small></span></div>`).join('')}${t.rows.length > 14 ? `<div><span class="g"><b>${t.rows.length - 14} earlier movements</b></span></div>` : ''}<div><span class="g"><b>Opening balance</b></span><span class="r num">${qty(m, t.open)}</span></div></div></div>`,
  b && b.units ? `<button class="btn" type="button" data-a="newadj" data-id="${id}" data-v="${esc(no)}">Adjust</button><button class="btn" type="button" data-a="return" data-id="${id}" data-v="${esc(no)}">Return</button>${d >= 0 ? `<button class="btn pri" type="button" data-a="newtr" data-id="${id}">Move</button>` : ''}` : '');
}

/* ---------- Supplier invoices ---------- */
/* GST inside a supplier invoice: by line when the lines are known, else the 5% every older sample invoice carries */
const taxIn = (n, v) => { if (!v?.lines) return n - n / 1.05; const l = v.lines.map(([id, q, c]) => [id, q, rateOf(med(id)), q * c]); return split(l, n).tax; };
const purchases = k => S.inv.filter(v => v.st === 'Approved' && v.d.startsWith(k));
/* Three-way match: what was ordered, what arrived, what was billed */
function match(v) { const p = S.pos.find(x => x.no === v.po), rows = v.lines.map(([id, n, c]) => { const m = med(id), ord = p.lines.find(x => x[0] === id)[1], got = p.recv.find(x => x[0] === id)[1], ok = got === n && Math.abs(c - m.cost) < .01; return {m, ord, got, n, c, ok, diff:n * c - Math.min(n, got) * m.cost}; }); return {rows, diff:Math.round(rows.reduce((a, r) => a + r.diff, 0)), ok:rows.every(r => r.ok)}; }
/* The supplier bills what was ordered. Two sample orders carry a mistake to find. */
function billFrom(p) { const v = {no:`${p.sup.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}/${1960 + p.no}`, sup:p.sup, po:p.no, d:iso(NOW), st:'To match', dn:0, lines:p.lines.map(([id, n], j) => [id, n, med(id).cost * (p.no === 317 && !j ? 1.05 : 1)])}; v.amt = Math.round(v.lines.reduce((a, [, n, c]) => a + n * c, 0)); S.inv.push(v); }
function buyInv() {
  const wait = S.inv.filter(v => v.st === 'To match'), done = S.inv.filter(v => v.st === 'Approved').sort((a, b) => a.d < b.d ? 1 : -1).slice(0, 10);
  const r = v => { const x = v.st === 'To match' ? match(v) : null; return row('inv', v.no, `<span class="dot ${x && !x.ok ? 'amber' : ''}">${ic('file')}</span>`, esc(v.sup), `Invoice ${v.no}, ${fDate(v.d)}, order ${v.po}`, inrS(v.amt - v.dn), x ? (x.ok ? '<span class="tag ok">Matches</span>' : `<span class="tag amber">${x.diff > 0 ? `${inr(x.diff)} too much` : 'Differs'}</span>`) : ''); };
  return `<section class="card"><header><div><h2>Waiting to match</h2><p class="muted">Compares the order, what arrived and what was billed</p></div></header><div class="rows">${wait.map(r).join('') || nil('check', 'Every invoice is matched', 'New ones appear when you receive a delivery.')}</div></section><section class="card"><header><h2>Approved</h2>${csvBtn('purch')}</header><div class="rows">${done.map(r).join('')}</div></section>`;
}
function invSheet(no) {
  const v = S.inv.find(x => x.no === no); if (v.st !== 'To match') return sheet(`Invoice ${v.no}`, esc(v.sup), `<dl class="figs"><div><dt>Billed, GST included</dt><dd>${inr(v.amt)}</dd></div>${v.dn ? `<div><dt>Debit note</dt><dd>${inr(-v.dn)}</dd></div>` : ''}<div><dt>GST credit</dt><dd>${inr(taxIn(v.amt - v.dn, v))}</dd></div></dl><p class="muted">Approved and added to the supplier’s account and the purchase register.</p>`);
  const x = match(v), cell = (a, bad) => `<td class="n ${bad ? 'off' : ''}">${a}</td>`;
  sheet(`Invoice ${v.no}`, `${esc(v.sup)}, order ${v.po}`, `${x.ok ? '<div class="note good">Order, delivery and invoice all agree.</div>' : `<div class="note">${x.rows.filter(r => !r.ok).map(r => `${esc(r.m.name)}: ${[r.got !== r.n && `billed ${nf0.format(r.n)}, received ${nf0.format(r.got)}`, Math.abs(r.c - r.m.cost) >= .01 && `rate ${inr2(r.c)} against ${inr2(r.m.cost)} agreed`].filter(Boolean).join('; ')}`).join('<br>')}</div>`}
  <div>${table(['Medicine', ['n', 'Order'], ['n', 'Came'], ['n', 'Billed'], ['n', 'Rate']], x.rows.map(r => `<tr><td>${esc(r.m.name)}</td>${cell(nf0.format(r.ord))}${cell(nf0.format(r.got), r.got !== r.n)}${cell(nf0.format(r.n), r.got !== r.n)}${cell(nf2.format(r.c), Math.abs(r.c - r.m.cost) >= .01)}</tr>`)).replace('class="tbl"', 'class="tbl tight"')}</div>
  <dl class="figs" style="grid-template-columns:repeat(2,1fr)"><div><dt>Invoice, GST included</dt><dd>${inr(v.amt)}</dd></div><div><dt>${x.diff > 0 ? 'You should pay' : 'GST credit'}</dt><dd>${inr(x.diff > 0 ? v.amt - x.diff : taxIn(v.amt, v))}</dd></div></dl>`,
  x.diff > 0 ? `<button class="btn" type="button" data-a="okinv" data-id="${v.no}" data-v="0">Accept as billed</button><button class="btn pri" type="button" data-a="okinv" data-id="${v.no}" data-v="${x.diff}">Debit note ${inr(x.diff)}</button>` : `<button class="btn pri big" type="button" data-a="okinv" data-id="${v.no}" data-v="0">Approve invoice</button>`);
}
/* Ordering: nothing is sent until a supplier is chosen */
function pickSup(lines, usual) { ui.ord = {lines, usual, sup:null}; supPick(); }
function supPick() {
  const o = ui.ord, one = o.lines.length === 1, m = med(o.lines[0][0]), val = o.lines.reduce((a, [id, q]) => a + q * med(id).cost, 0);
  sheet('Choose a supplier', one ? `For ${esc(m.name)}` : `For ${plural(o.lines.length, 'medicine')}`, `<div class="shops" role="group" aria-label="Suppliers">${S.sups.map((s, i) => { const due = account(s).bal; return `<button class="press" type="button" data-a="ordsup" data-id="${i}" aria-pressed="${s === o.sup}"><span class="dot">${ic(s === o.sup ? 'check' : 'buy')}</span><span><b>${esc(s)}</b><small>${s === o.usual ? 'Usual supplier. ' : ''}${due > 0 ? `You owe ${inrS(due)}` : 'Nothing due'}</small></span></button>`; }).join('')}</div>
  ${one ? `<label class="f">Packs to order<input id="ordq" inputmode="numeric" autocomplete="off" value="${esc(String(o.q ?? o.lines[0][1]))}"></label>` : `<div><h3>Medicines</h3><div class="rows">${o.lines.map(([id, q]) => `<div>${glyph(med(id))}<span class="g"><b>${esc(med(id).name)}</b></span><span class="r num">+ ${nf0.format(q)}</span></div>`).join('')}</div></div><p class="muted">Worth ${inr(val)} at your usual rates.</p>`}
  ${o.sup && o.sup !== o.usual ? `<label class="tick"><input type="checkbox" id="ordusual" ${o.keep ? 'checked' : ''}><span>Make this the usual supplier<small>Next time ${one ? 'this medicine is' : 'these medicines are'} suggested under ${esc(o.sup)}</small></span></label>` : ''}<p class="err" id="orderr" role="alert"></p>`,
  `<button class="btn pri big" type="button" data-a="sendord" ${o.sup ? '' : 'disabled'}>${o.sup ? 'Send order' : 'Choose a supplier first'}</button>`);
}
const ordKeep = () => { const o = ui.ord; if ($('#ordq')) o.q = $('#ordq').value; if ($('#ordusual')) o.keep = $('#ordusual').checked; };
/* Supplier account: invoices add, debit notes, returns and payments take away */
function account(sup) {
  const l = [...S.inv.filter(v => v.sup === sup && v.st === 'Approved').flatMap(v => [{d:v.d, t:`Invoice ${v.no}`, a:v.amt}, ...(v.dn ? [{d:iso(NOW), t:`Debit note, ${v.no}`, a:-v.dn}] : [])]), ...S.returned.filter(x => x.sup === sup).map(x => ({d:x.d, t:`Return, batch ${x.no}`, a:-Math.round(x.val)})), ...S.pays.filter(x => x.sup === sup).map(x => ({d:x.d, t:'Payment', a:-x.amt}))].sort((a, b) => a.d < b.d ? -1 : 1);
  let bal = 0; l.forEach(x => x.bal = bal += x.a); return {l, bal, hold:S.inv.filter(v => v.sup === sup && v.st === 'To match').reduce((a, v) => a + v.amt, 0)};
}
function supSheet(i) {
  const s = S.sups[i], a = account(s);
  const x = S.supInfo[s]; sheet(esc(s), a.bal > 0 ? `You owe ${inr(a.bal)}` : 'Nothing to pay', `<p class="muted">${[x.city, x.phone, x.lic && `Licence ${x.lic}`, `${x.terms} days credit`].filter(Boolean).map(esc).join(', ')}</p>${a.hold ? `<div class="note">${inr(a.hold)} is on hold until its invoice is matched.</div>` : ''}${a.bal > 0 ? `<label class="f" data-need="approve">Amount paid<input id="samt" inputmode="numeric" value="${a.bal}"></label><p class="err" id="samterr" role="alert"></p>` : ''}<div><h3>Account</h3><div class="rows">${[...a.l].reverse().slice(0, 14).map(x => `<div><span class="g"><b>${esc(x.t)}</b><small>${fDate(x.d, {day:'numeric', month:'short', year:'numeric'})}</small></span><span class="r num">${inr(x.a)}<small>${inr(x.bal)} due</small></span></div>`).join('')}</div></div>`, a.bal > 0 ? `<button class="btn pri big" type="button" data-a="paysup" data-id="${i}">Record payment</button>` : '');
}
const overLimit = (j, val) => { const p = S.mode === 'wholesale' && j.st < 4 && S.people.find(x => x.name === j.who), x = p ? owed(p) + val - p.limit : 0; return x > 0 ? `<div class="note">Dispatching this takes ${esc(p.name)} ${inr(x)} over the ${inrS(p.limit)} credit limit.</div>` : ''; };

/* ---------- Stores, warehouse and transfers ---------- */
const STEPS = ['Requested', 'Approved', 'On the way', 'Received'], hub = () => S.sites.find(s => s.kind === 'Warehouse'), here = () => S.sites.find(s => s.here);
const at = (s, m) => s.here ? m.batches : s.b[m.id], fresh = (s, m) => at(s, m).filter(b => b.units > 0 && daysTo(b.exp) >= 0).sort((a, b) => a.exp < b.exp ? -1 : 1), have = (s, m) => fresh(s, m).reduce((a, b) => a + b.units, 0), floor = (s, m) => Math.max(1, Math.ceil(m.min * (s.here ? 1 : s.f * .6)));
const coming = (s, m) => S.tr.filter(t => t.to === s.id && t.st < 3).flatMap(t => t.lines).filter(l => l.id === m.id).reduce((a, l) => a + l.packs, 0);
const siteVal = s => S.meds.reduce((a, m) => a + at(s, m).reduce((x, b) => x + b.units, 0) * m.cost / m.pack, 0), siteLow = s => S.meds.filter(m => have(s, m) / m.pack < floor(s, m));
const trVal = t => t.lines.reduce((a, l) => a + l.packs * med(l.id).cost, 0), trTag = t => `<span class="tag ${['amber', '', 'amber', 'ok'][t.st]}">${STEPS[t.st]}</span>`;
function topUps() { const w = hub(); return S.sites.filter(s => s !== w).map(s => ({s, l:siteLow(s).filter(m => !coming(s, m)).map(m => { const need = Math.ceil((floor(s, m) * 2 - have(s, m) / m.pack) / 5) * 5, spare = Math.floor(have(w, m) / m.pack) - floor(w, m); return {m, q:Math.min(need, Math.floor(spare / 5) * 5)}; }).filter(x => x.q > 0)})).filter(x => x.l.length); }
V.stores = () => {
  const open = S.tr.filter(t => t.st < 3).length, body = {over:stOver, stock:stStock, moves:stMoves}[ui.stv]();
  return `<div class="wrap">${head('Stores', `${plural(S.sites.length, 'location')}, supplied from ${hub().name}`, `<div class="acts"><button class="btn" type="button" data-a="newstore">Add store</button><button class="btn pri" type="button" data-a="newtr">${ic('plus')}New transfer</button></div>`)}<div class="chips">${seg('stv', [['over', 'Overview'], ['stock', 'Stock by store'], ['moves', `Transfers${open ? `, ${open} open` : ''}`]], ui.stv)}</div>${body}</div>`;
};
function stOver() {
  const tu = topUps();
  return `<section class="card">${table(['Location', ['n', 'Stock at cost'], ['n hide-s', 'Running low'], ['n hide-s', 'Expiring in 90 days'], ['n', 'On the way']], S.sites.map(s => { const way = S.tr.filter(t => t.to === s.id && t.st === 2).length, ex = S.meds.reduce((a, m) => a + fresh(s, m).filter(b => daysTo(b.exp) <= 90).length, 0), low = siteLow(s).length; return `<tr data-a="store" data-id="${s.id}" tabindex="0"><td><span class="who"><span class="dot">${ic(s.kind === 'Store' ? 'store' : 'wholesale')}</span><span><b>${esc(s.name)}</b><small>${s.here ? 'You are here' : s.kind}</small></span></span></td><td class="n">${inrS(siteVal(s))}</td><td class="n hide-s">${low ? plural(low, 'medicine') : 'None'}</td><td class="n hide-s">${ex ? plural(ex, 'batch', 'batches') : 'None'}</td><td class="n">${way ? plural(way, 'transfer') : 'None'}</td></tr>`; }))}</section>
  ${tu.map(({s, l}) => `<section class="card"><header><div><h2>Top up ${s.name}</h2><p class="muted">${hub().name} has enough to spare</p></div><button class="btn" type="button" data-a="topup" data-id="${s.id}">Request all</button></header><div class="rows">${l.slice(0, 5).map(({m, q}) => `<div>${glyph(m)}<span class="g"><b>${esc(m.name)}</b><small>${qty(m, have(s, m))} left there</small></span><span class="r num">+ ${nf0.format(q)}</span></div>`).join('')}${l.length > 5 ? `<div><span class="g muted">and ${l.length - 5} more</span></div>` : ''}</div></section>`).join('') || `<section class="card">${nil('check', 'Every store is stocked', 'Top-ups appear here when a store runs low.')}</section>`}`;
}
function stStock() { return `<label class="field">${ic('search')}<span class="sr">Find medicine</span><input id="siteq" type="search" autocomplete="off" placeholder="Medicine or salt" value="${esc(ui.stq)}"></label><section class="card" id="sitelist">${siteList()}</section>`; }
function siteList() {
  const q = ui.stq.trim().toLowerCase(), l = S.meds.filter(m => !q || (m.name + m.mol).toLowerCase().includes(q)); if (!l.length) return nil('search', 'No match', 'Try a salt name.');
  return `<p class="muted" style="margin-bottom:6px">Whole packs that can be sold. Amber means below that store’s reorder level.</p>` + table(['Medicine', ...S.sites.map(s => ['n', s.name])], l.map(m => `<tr data-a="newtr" data-id="${m.id}" tabindex="0"><td><span class="who">${glyph(m, 34)}<b>${esc(m.name)}</b></span></td>${S.sites.map(s => { const p = Math.floor(have(s, m) / m.pack); return `<td class="n"><span class="${p < floor(s, m) ? 'tag amber' : ''}">${nf0.format(p)}</span></td>`; }).join('')}</tr>`)).replace('class="tbl"', 'class="tbl grid4"');
}
function stMoves() { return `<section class="card"><div class="rows">${[...S.tr].sort((a, b) => (a.st === 3) - (b.st === 3) || b.no - a.no).map(t => row('tr', t.no, `<span class="dot">${ic('buy')}</span>`, `${S.sites[t.from].name} to ${S.sites[t.to].name}`, `Transfer ${t.no}, ${t.lines.map(l => esc(med(l.id).name)).slice(0, 2).join(', ')}${t.lines.length > 2 ? ` and ${t.lines.length - 2} more` : ''}`, inrS(trVal(t)), trTag(t))).join('')}</div></section>`; }
function trSheet(no) {
  const t = S.tr.find(x => x.no === +no), F = S.sites[t.from], T = S.sites[t.to], by = [T.name, hub().name, F.name, T.name], short = t.lines.filter(l => l.got != null && l.got < l.packs), over = trVal(t) > 5e4;
  sheet(`Transfer ${t.no}`, `${F.name} to ${T.name}`, `<ol class="track">${STEPS.map((s, i) => `<li class="${i <= t.st ? 'on' : ''}"><b>${s}</b><small>${t.log[i] ? `${stamp(t.log[i])}, ${by[i]}` : i === t.st + 1 ? 'Next' : ''}</small></li>`).join('')}</ol>
  ${short.length ? `<div class="note">${short.map(l => `${esc(med(l.id).name)} arrived ${l.packs - l.got} short`).join('<br>')}</div>` : ''}<div><h3>Medicines</h3><div class="rows">${t.lines.map((l, i) => { const m = med(l.id), lack = t.st < 2 && have(F, m) < l.packs * m.pack; return `<div>${glyph(m)}<span class="g"><b>${esc(m.name)}</b><small>${l.b ? l.b.map(b => `Batch ${esc(b.no)}, expires ${fExp(b.exp)}`).join('; ') : `${qty(m, have(F, m))} at ${F.name}`}</small>${lack ? '<span class="tag red">Not enough stock</span>' : ''}</span>${t.st === 2 ? `<label class="got"><span class="sr">Received packs of ${esc(m.name)}</span><input id="tg${i}" inputmode="numeric" value="${l.packs}"><small>of ${nf0.format(l.packs)}</small></label>` : `<span class="r num">${nf0.format(l.got ?? l.packs)}</span>`}</div>`; }).join('')}</div></div><p class="err" id="trerr" role="alert"></p>
  <p class="muted">Worth ${inrS(trVal(t))}. Moves on delivery challan DC-${t.no}: stores under one GST number in the same state pay no GST on it.${over ? ' Above ₹50,000, check if an e-way bill is needed.' : ''}</p>`,
  t.st < 3 ? `${t.st ? '' : `<button class="btn" type="button" data-a="declinetr" data-id="${t.no}">Decline</button>`}<button class="btn pri" type="button" data-a="steptr" data-id="${t.no}">${['Approve', 'Send out', 'Receive'][t.st]}</button>` : '');
}
function newTr() {
  const n = ui.tr, F = S.sites[n.from], m = med(n.id), a = Math.floor(have(F, m) / m.pack), site = (k, l) => `<label class="f">${l}<select id="${k}">${S.sites.map(s => opt(s.id, s.name, s.id === n[k === 'trf' ? 'from' : 'to'])).join('')}</select></label>`;
  sheet('New transfer', 'Stock leaves when it is sent out, and joins the other store when received', `<div class="two">${site('trf', 'From')}${site('trt', 'To')}</div><label class="f">Medicine<select id="trm">${S.meds.map(x => opt(x.id, esc(x.name), x.id === n.id)).join('')}</select></label><p class="muted">${nf0.format(a)} at ${F.name}, ${nf0.format(Math.floor(have(S.sites[n.to], m) / m.pack))} at ${S.sites[n.to].name}</p><div class="inline"><label class="f">Packs<input id="trq" inputmode="numeric" value="${n.q}"></label><button class="btn" type="button" data-a="traddl">Add to list</button></div><p class="err" id="trerr" role="alert"></p>
  <div><h3>On this transfer</h3><div class="rows">${n.lines.map((l, i) => `<div>${glyph(med(l.id))}<span class="g"><b>${esc(med(l.id).name)}</b><small>${nf0.format(l.packs)} ${unit(med(l.id), l.packs)}</small></span><button class="btn sm" type="button" data-a="trrm" data-id="${i}">Remove</button></div>`).join('') || '<p class="muted">Nothing added yet.</p>'}</div></div>`, `<button class="btn pri big" type="button" data-a="sendreq" ${n.lines.length ? '' : 'disabled'}>Send request</button>`);
}

/* ---------- Registers ---------- */
const buyerOnly = () => S.mode === 'wholesale';
const rxRows = sch => good().flatMap(b => b.items.filter(([id]) => med(id).sch === sch).map(([id, u]) => ({b, m:med(id), u, no:[...new Set(S.log.filter(x => x.id === id && x.ref === `Bill ${b.no}`).map(x => x.no))].join(', ')}))).reverse();
const who2 = b => buyerOnly() ? [b.who, S.people.find(p => p.name === b.who)?.lic || 'On file'] : [b.rx.pat, b.rx.doc];
V.registers = () => { const body = {rx:regScripts, h:() => regRx('H'), h1:() => regRx('H1'), x:regX}[ui.reg](); return `<div class="wrap">${head('Registers', 'Written automatically from each bill, delivery and transfer', buyerOnly() ? '' : `<button class="btn pri" type="button" data-a="newrx">${ic('plus')}Record prescription</button>`)}<div class="chips">${seg('reg', [...(buyerOnly() || !can('rx') ? [] : [['rx', 'Prescriptions']]), ['h', 'Schedule H'], ['h1', 'Schedule H1'], ['x', 'Schedule X']], ui.reg)}</div>${body}</div>`; };
function regRx(sch) {
  const l = rxRows(sch), w = buyerOnly(), full = sch === 'H1';
  return `<section class="card"><header><div><h2>Schedule ${sch} sales, today</h2><p class="muted">${w ? 'Sold only to licensed buyers' : full ? 'Prescriber’s name and address, patient, medicine and quantity. Keep for three years.' : 'Sold on a doctor’s prescription only'}</p></div>${l.length ? csvBtn(sch.toLowerCase()) : ''}</header>${l.length ? table(['Medicine', w ? 'Buyer' : 'Patient', ['hide-s', w ? 'Licence' : 'Prescriber'], ['n', 'Quantity']], l.slice(0, 40).map(x => { const [p, d] = who2(x.b); return `<tr data-a="receipt" data-id="${x.b.no}" tabindex="0"><td><b>${esc(x.m.name)}</b><br><small class="muted">Bill ${x.b.no}, ${hm(x.b.t)}, batch ${esc(x.no)}</small></td><td>${esc(p)}<small class="muted only-s">${esc(d)}${full && !w ? `, ${esc(x.b.rx.addr)}` : ''}</small></td><td class="hide-s">${esc(d)}${full && !w ? `<br><small class="muted">${esc(x.b.rx.addr)}</small>` : ''}</td><td class="n">${nf0.format(x.u)}</td></tr>`; })) + (l.length > 40 ? `<p class="muted" style="margin-top:12px">Latest 40 of ${l.length}. The CSV has all of them.</p>` : '') : nil('registers', `No Schedule ${sch} sales yet today`, 'They appear here as soon as one is billed.')}</section>`;
}
function xParty(x) { const b = x.ref.startsWith('Bill') && findBill(+x.ref.slice(5)); return b && b.rx ? [`${b.rx.pat}, ${b.rx.pad}`, `${b.rx.doc}, ${b.rx.addr}`] : [x.who, x.ref]; }
function regX() {
  return `<p class="muted">Each medicine has its own page with a running balance. ${buyerOnly() ? 'Sold only to buyers licensed for Schedule X.' : 'Keep the duplicate prescription for two years.'} Stored in the locker.</p>` + S.meds.filter(m => m.sch === 'X').map(m => { const t = trail(m), inn = t.rows.filter(x => x.u > 0).reduce((a, x) => a + x.u, 0), out = t.rows.filter(x => x.u < 0).reduce((a, x) => a - x.u, 0), n = m.pack > 1 ? 'tablets' : 'units';
    return `<section class="card"><header><h2>${esc(m.name)}</h2>${csvBtn('x')}</header><dl class="figs four"><div><dt>Opening</dt><dd>${nf0.format(t.open)}</dd></div><div><dt>Received</dt><dd>${nf0.format(inn)}</dd></div><div><dt>Supplied</dt><dd>${nf0.format(out)}</dd></div><div><dt>Balance, ${n}</dt><dd>${nf0.format(t.open + inn - out)}</dd></div></dl>${t.rows.length ? table([buyerOnly() ? 'Buyer' : 'Patient or source', ['hide-s', buyerOnly() ? 'Bill' : 'Prescriber'], ['n', 'In'], ['n', 'Out'], ['n', 'Balance']], t.rows.map(x => { const [a, b] = xParty(x); return `<tr><td>${esc(a)}<br><small class="muted">${stamp(x)}, ${esc(x.ref)}, batch ${esc(x.no)}</small><small class="muted only-s">${b === x.ref ? '' : esc(b)}</small></td><td class="hide-s">${esc(b)}</td><td class="n">${x.u > 0 ? nf0.format(x.u) : ''}</td><td class="n">${x.u < 0 ? nf0.format(-x.u) : ''}</td><td class="n">${nf0.format(x.bal)}</td></tr>`; })) : '<p class="muted" style="margin-top:14px">No movement yet.</p>'}</section>`; }).join('');
}
const monthSeg = () => seg('gst', [['-1', 'Last month'], ['0', 'This month']], String(ui.gst)), taxCells = (v, t = v / 1.05) => { const h = (v - t) / 2; return `<td class="n">${inr(t)}</td><td class="n hide-s">${inr(h)}</td><td class="n hide-s">${inr(h)}</td><td class="n">${inr(v)}</td>`; }, taxHeads = [['n', 'Taxable'], ['n hide-s', 'CGST'], ['n hide-s', 'SGST'], ['n', 'Total']];
const salesDays = g => [...(ui.gst ? [] : [{d:iso(NOW), total:todayTotal() - todayRet(), tx:todayTx(), bills:good().length}]), ...[...g.days].reverse()];
function regSales() { const g = gstData(); return `<section class="card"><header><h2>Sales register, ${g.name}</h2>${monthSeg()}</header>${table(['Date', ['n hide-s', 'Bills'], ...taxHeads], salesDays(g).map(x => `<tr><td>${fDate(x.d, {day:'numeric', month:'short', weekday:'short'})}</td><td class="n hide-s">${nf0.format(x.bills)}</td>${taxCells(x.total, x.tx)}</tr>`), `<tr><td>Total</td><td class="hide-s"></td>${taxCells(g.sales, g.taxable)}</tr>`)}<div class="after">${csvBtn('regsales')}</div></section>`; }
function regPurch() { const g = gstData(), l = [...purchases(g.k)].sort((a, b) => a.d < b.d ? 1 : -1), wait = S.inv.filter(v => v.st === 'To match' && v.d.startsWith(g.k)); return `<section class="card"><header><h2>Purchase register, ${g.name}</h2>${monthSeg()}</header>${wait.length ? `<div class="note" style="margin-bottom:12px">${plural(wait.length, 'invoice')} worth ${inrS(wait.reduce((a, v) => a + v.amt, 0))} not counted until matched.</div>` : ''}${table(['Supplier invoice', ...taxHeads], l.map(v => `<tr data-a="inv" data-id="${v.no}" tabindex="0"><td><b>${v.no}</b><br><small class="muted">${esc(v.sup)}, ${fDate(v.d)}${v.dn ? `, less debit note ${inr(v.dn)}` : ''}</small></td>${taxCells(v.amt - v.dn, v.amt - v.dn - taxIn(v.amt - v.dn, v))}</tr>`), `<tr><td>Total</td>${taxCells(l.reduce((a, v) => a + v.amt - v.dn, 0), l.reduce((a, v) => a + v.amt - v.dn - taxIn(v.amt - v.dn, v), 0))}</tr>`)}<div class="after">${csvBtn('purch')}</div></section>`; }
function checks() {
  const nos = S.bills.map(b => b.no), gap = nos.some((n, i) => i && n !== nos[i - 1] + 1), wait = S.inv.filter(v => v.st === 'To match').length, blank = S.bills.filter(b => !buyerOnly() && !b.void && b.items.some(([id]) => med(id).sch !== 'OTC') && !(b.rx?.doc && b.rx?.pat)).length;
  return [[!gap, gap ? 'Bill numbers have a gap' : 'Bill numbers run without a gap'], [!S.meds.some(m => !S.hsn.some(h => h.code === m.hsn)), 'Every medicine has an HSN code and a GST rate'], [!blank, blank ? `${plural(blank, 'bill')} missing prescription details` : buyerOnly() ? 'Every buyer has a licence number on file' : 'Every prescription bill has a doctor and patient'], [!wait, wait ? `${plural(wait, 'supplier invoice')} still to match` : 'Every supplier invoice is matched', 'inv']];
}
function regTax() {
  const g = gstData(), h = v => `<td class="n">${inr(v / 2)}</td><td class="n">${inr(v / 2)}</td><td class="n">${inr(v)}</td>`, net = g.tax - g.itc, c = checks();
  return `<section class="card"><header><h2>Tax ledger, ${g.name}</h2>${monthSeg()}</header>${table(['Entry', ['n', 'CGST'], ['n', 'SGST'], ['n', 'Total']], [`<tr><td>GST collected on sales</td>${h(g.tax)}</tr>`, `<tr><td>Less GST credit on purchases</td>${h(-g.itc)}</tr>`], `<tr><td>${net < 0 ? 'Credit carried forward' : 'To pay'}</td>${h(Math.abs(net))}</tr>`)}<div class="after">${csvBtn('tax')}<button class="btn sm" type="button" data-a="openrep" data-v="GSTR-1 preparation">Open GSTR-1</button></div></section>
  <section class="card"><header><div><h2>Before you file</h2><p class="muted">${c.every(x => x[0]) ? 'Nothing left to fix' : `${plural(c.filter(x => !x[0]).length, 'thing')} to fix`}</p></div></header><div class="rows">${c.map(([ok, t, to]) => ok || !to ? `<div><span class="dot ${ok ? '' : 'red'}">${ic(ok ? 'check' : 'x')}</span><span class="g"><b>${t}</b></span></div>` : `<button type="button" data-a="toinv"><span class="dot amber">${ic('file')}</span><span class="g"><b>${t}</b></span><span class="link">Match</span></button>`).join('')}</div></section><p class="muted" style="font-size:14px">Assumes every sale and purchase is within one state. Have your CA confirm before filing.</p>`;
}
function opsCsv(v) {
  const tx = (n, t = n / 1.05) => { return [t, (n - t) / 2, (n - t) / 2, n].map(x => x.toFixed(2)); }, T = ['Taxable', 'CGST', 'SGST', 'Total'], w = buyerOnly();
  if (v === 'moves') return [['Date', 'Time', 'Medicine', 'Batch', 'Reason', 'Reference', 'Party', 'Units'], ...newest(S.log).map(x => [x.d, hm(x.t), med(x.id).name, x.no, x.why, x.ref, x.who, x.u])];
  if (v === 'h' || v === 'h1') return [['Date', 'Bill', 'Medicine', 'Batch', 'Quantity', ...(w ? ['Buyer', 'Licence'] : ['Patient', 'Prescriber', 'Prescriber address'])], ...rxRows(v.toUpperCase()).map(x => [iso(NOW), x.b.no, x.m.name, x.no, x.u, ...who2(x.b), ...(w ? [] : [x.b.rx.addr])])];
  if (v === 'x') return [['Date', 'Time', 'Medicine', 'Batch', 'Party', 'Prescriber or reference', 'In', 'Out', 'Balance'], ...S.meds.filter(m => m.sch === 'X').flatMap(m => trail(m).rows.reverse().map(x => [x.d, hm(x.t), m.name, x.no, ...xParty(x), Math.max(0, x.u), Math.max(0, -x.u), x.bal]))];
  const g = gstData(); if (v === 'regsales') return [['Date', 'Bills', ...T], ...salesDays(g).map(x => [x.d, x.bills, ...tx(x.total, x.tx)])];
  if (v === 'purch') return [['Date', 'Invoice', 'Supplier', 'Debit note', ...T], ...purchases(g.k).map(x => [x.d, x.no, x.sup, x.dn, ...tx(x.amt - x.dn, x.amt - x.dn - taxIn(x.amt - x.dn, x))])];
  return [['Entry', 'CGST', 'SGST', 'Total'], ...[['GST collected on sales', g.tax], ['GST credit on purchases', -g.itc], ['Net', g.tax - g.itc]].map(([l, n]) => [l, n / 2, n / 2, n].map(x => typeof x === 'number' ? x.toFixed(2) : x))];
}

/* What these add to the Today list */
function opsNeeds() {
  const n = [], bad = S.inv.filter(v => v.st === 'To match' && !match(v).ok), h = here(), inn = S.tr.find(t => t.st === 2 && t.to === h.id), ask = S.tr.filter(t => t.st === 0);
  if (bad.length) n.push({a:'inv', id:bad[0].no, c:'amber', i:'file', b:`Supplier billed ${inr(match(bad[0]).diff)} too much`, s:`${esc(bad[0].sup)}, invoice ${bad[0].no}`, do:'Match'});
  if (inn) n.push({a:'tr', id:inn.no, c:'', i:'stores', b:`Transfer coming from ${S.sites[inn.from].name}`, s:inn.lines.map(l => esc(med(l.id).name)).join(', '), do:'Receive'});
  if (ask.length) n.push({a:'totr', c:'', i:'stores', b:`${plural(ask.length, 'transfer request')} to approve`, s:ask.map(t => `${S.sites[t.to].name} is asking`).join(', '), do:'Approve'});
  return n;
}

/* ---------- Actions ---------- */
const packsIn = v => { const n = Number(String(v).replace(/[,\s]/g, '')); return Number.isInteger(n) && n >= 0 ? n : NaN; };
Object.assign(A, {
  ordsup:d => { ordKeep(); ui.ord.sup = S.sups[+d.id]; supPick(); $(`#sheet [data-a=ordsup][data-id="${d.id}"]`).focus({preventScroll:true}); },
  sendord:() => {
    ordKeep(); const o = ui.ord, one = o.lines.length === 1; if (!o.sup) return; if (one) { const q = packsIn(o.q); if (!(q > 0)) { $('#orderr').textContent = 'Enter how many packs to order.'; $('#ordq').focus(); return; } o.lines[0][1] = q; }
    keep(); if (o.keep && o.sup !== o.usual) o.lines.forEach(([id]) => med(id).sup = o.sup); const name = one ? med(o.lines[0][0]).name : plural(o.lines.length, 'medicine');
    S.pos.unshift({no:S.nextPo++, sup:o.sup, d:iso(NOW), st:'Sent', lines:o.lines}); shut(); draw(true); toast(`${name} ordered from ${o.sup}`, true);
  },
  newmed:d => medForm(null, {...(d.id ? {code:d.id} : {}), ...(d.v === 'typed' ? {name:ui.posQ.trim()} : {})}), editmed:d => medForm(+d.id), savemed:saveMed,
  scan:() => scanSheet(), scantry:d => onScan(d.v), camera, stk:d => { ui.stk = d.v; retab(d.v); }, batch:d => batchSheet(+d.id, d.v),
  inv:d => invSheet(d.id), toinv:() => { ui.buy = 'inv'; go('buy', true); }, sup:d => supSheet(+d.id),
  okinv:d => { keep(); const v = S.inv.find(x => x.no === d.id); v.st = 'Approved'; v.dn = +d.v; shut(); draw(true); toast(v.dn ? `Approved with a debit note for ${inr(v.dn)}` : 'Invoice approved', true); },
  paysup:d => { const s = S.sups[+d.id], b = account(s).bal, v = packsIn($('#samt').value.replace('₹', '')); if (!(v > 0) || v > b) { $('#samterr').textContent = `Enter an amount from ₹1 to ${inr(b)}.`; return; } keep(); S.pays.push({sup:s, d:iso(NOW), amt:v}); shut(); draw(true); toast(`${inr(v)} payment recorded`, true); },
  limit:d => { const v = packsIn($('#lim').value.replace('₹', '')), p = S.people[+d.id]; if (!(v > 0)) { $('#amterr').textContent = 'Enter a credit limit above zero.'; return; } keep(); p.limit = v; draw(true); personSheet(+d.id); },
  stv:d => { ui.stv = d.v; retab(d.v); }, reg:d => { ui.reg = d.v; retab(d.v); }, tr:d => trSheet(d.id), totr:() => { ui.stv = 'moves'; go('stores', true); },
  newtr:d => { const w = hub(), h = here(), id = d.id ? +d.id : 0; ui.tr = {from:w.id, to:w === h ? S.sites.find(s => s !== w).id : h.id, id, q:10, lines:[]}; if (d.id && view === 'stores') { const l = S.sites.filter(s => s !== w).sort((a, b) => have(a, med(id)) / a.f - have(b, med(id)) / b.f)[0]; ui.tr.to = l.id; } else if (d.id && w !== h) Object.assign(ui.tr, {from:h.id, to:S.sites.find(s => s !== h && s !== w).id}); newTr(); },
  traddl:() => { const n = ui.tr, m = med(n.id), q = packsIn($('#trq').value), a = Math.floor(have(S.sites[n.from], m) / m.pack), old = n.lines.find(l => l.id === n.id); if (!(q > 0)) { $('#trerr').textContent = 'Enter how many packs to move.'; return; } if (q + (old?.packs || 0) > a) { $('#trerr').textContent = `Only ${nf0.format(a)} at ${S.sites[n.from].name}.`; return; } if (old) old.packs += q; else n.lines.push({id:n.id, packs:q, b:null}); newTr(); },
  trrm:d => { ui.tr.lines.splice(+d.id, 1); newTr(); },
  sendreq:() => { keep(); const n = ui.tr; S.tr.push({no:S.nextTr++, from:n.from, to:n.to, st:0, lines:n.lines, log:[{d:iso(NOW), t:1060}]}); ui.stv = 'moves'; shut(); if (view === 'stores') draw(true); else go('stores'); toast('Transfer requested', true); },
  topup:d => { const x = topUps().find(y => y.s.id === +d.id); keep(); S.tr.push({no:S.nextTr++, from:hub().id, to:x.s.id, st:0, lines:x.l.map(({m, q}) => ({id:m.id, packs:q, b:null})), log:[{d:iso(NOW), t:1060}]}); ui.stv = 'moves'; draw(true); toast(`Top-up requested for ${x.s.name}`, true); },
  declinetr:d => { keep(); S.tr = S.tr.filter(t => t.no !== +d.id); shut(); draw(true); toast('Request declined', true); },
  steptr:d => {
    const t = S.tr.find(x => x.no === +d.id), F = S.sites[t.from], T = S.sites[t.to], er = $('#trerr');
    if (t.st < 2) { const l = t.lines.find(x => have(F, med(x.id)) < x.packs * med(x.id).pack); if (l) { er.textContent = `${F.name} does not have enough ${med(l.id).name}.`; return; } }
    const got = t.st === 2 ? t.lines.map((l, i) => packsIn($('#tg' + i).value)) : [], bad = got.findIndex((n, i) => !(n >= 0 && n <= t.lines[i].packs)); if (bad > -1) { er.textContent = `Enter 0 to ${nf0.format(t.lines[bad].packs)} for ${med(t.lines[bad].id).name}.`; return; }
    keep();
    if (t.st === 1) t.lines.forEach(l => { const m = med(l.id); let u = l.packs * m.pack; l.b = []; for (const b of fresh(F, m)) { if (!u) break; const n = Math.min(u, b.units); b.units -= n; u -= n; l.b.push({no:b.no, exp:b.exp, units:n}); if (F.here) logMove(m, b.no, -n, 'Sent out', `Transfer ${t.no}`, T.name); } });
    if (t.st === 2) t.lines.forEach((l, i) => { const m = med(l.id); let u = (l.got = got[i]) * m.pack; l.b.forEach(b => { const n = Math.min(u, b.units); u -= n; if (!n) return; addBatch(at(T, m), {no:b.no, exp:b.exp, units:n}); if (T.here) logMove(m, b.no, n, 'Came in', `Transfer ${t.no}`, F.name); }); });
    t.st++; t.log.push({d:iso(NOW), t:1060}); shut(); draw(true); toast(`Transfer ${t.no}: ${STEPS[t.st].toLowerCase()}`, true);
  }
});
document.addEventListener('input', e => { if (e.target.id === 'siteq') { ui.stq = e.target.value; $('#sitelist').innerHTML = siteList(); } });
document.addEventListener('change', e => {
  const t = e.target; if (t.id === 'rxdoc') { const d = DOCS.find(x => x[0] === t.value), a = $('#rxaddr'); if (d && a && !a.value) a.value = d[1]; }
  if (!ui.tr || !/^tr[ftm]$/.test(t.id)) return; const n = ui.tr, v = +t.value; n.q = $('#trq').value;
  if (t.id === 'trm') n.id = v; else { const k = t.id === 'trf' ? 'from' : 'to', o = k === 'from' ? 'to' : 'from'; if (n[o] === v) n[o] = n[k]; n[k] = v; if (n.lines.length) n.lines = n.lines.filter(l => l.packs * med(l.id).pack <= have(S.sites[n.from], med(l.id))); } newTr(); $('#' + t.id).focus();
});
