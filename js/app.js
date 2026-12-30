/* PharmaHub demo app. State lives in memory: a reload starts fresh. */
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const states = {}, scrolls = {};
let S, M, view = 'today', snap = null;
const ui = {range:'today', stockF:'all', stockQ:'', posQ:'', cur:0, open:null, rep:'sales', gst:0, buy:'suggest', pay:'UPI', given:0, rxDoc:'', rxPat:'', palQ:'', palI:0};
const NAMES = {today:'Today', requests:'', bill:'Billing', stock:'Stock', expiry:'Expiry', buy:'Purchases', khata:'Customers', reports:'Reports', sales:'Sales', gst:'GST', team:'Team', settings:'Settings'};
const vname = v => S?.set.lang === 'hi' && (v === 'requests' && S.mode === 'hospital' ? 'इंडेंट' : HINDI[v]) || (v === 'requests' ? M.reqLabel : NAMES[v]);

/* ---------- Stock maths ---------- */
const med = id => S.meds[id];
const live = m => m.batches.filter(b => b.units > 0 && daysTo(b.exp) >= 0).sort((a, b) => a.exp < b.exp ? -1 : 1);
const avail = m => live(m).reduce((a, b) => a + b.units, 0);
const packs = m => avail(m) / m.pack;
const isLow = m => packs(m) < m.min;
const hasLoose = m => m.pack > 1;
const unit = (m, n = 2) => hasLoose(m) ? (n === 1 ? 'strip' : 'strips') : (n === 1 ? 'unit' : 'units');
const qty = (m, u) => { const f = Math.floor(u / m.pack), l = u % m.pack; return [f ? `${nf0.format(f)} ${unit(m, f)}` : '', l ? `${l} ${m.form === 'cap' ? 'cap' : 'tab'}${l > 1 ? 's' : ''}` : ''].filter(Boolean).join(' + ') || `0 ${unit(m)}`; };
const cost = (m, u) => u * m.price / m.pack;
/* Offer on some medicines: every 11th pack is free */
const freePacks = (m, u) => m.deal ? Math.floor(u / m.pack / 11) : 0, lineAmt = (m, u) => cost(m, u - freePacks(m, u) * m.pack);
/* First expiry, first out: always picks from the batch that expires soonest */
function fefo(m, u) { const out = []; for (const b of live(m)) { if (u <= 0) break; const n = Math.min(u, b.units); out.push({no:b.no, exp:b.exp, units:n}); u -= n; } return out; }
/* Every change to stock goes through here or logs itself, so a batch's trail always adds up */
const logMove = (m, no, u, why, ref, who) => S.log.push({d:iso(NOW), t:1060, id:m.id, no, u, why, ref, who});
function take(m, u, why, ref, who) { fefo(m, u).forEach(x => { m.batches.find(b => b.no === x.no).units -= x.units; logMove(m, x.no, -x.units, why, ref, who); }); }
const expiring = d => S.meds.flatMap(m => m.batches.filter(b => b.units > 0 && daysTo(b.exp) <= d).map(b => ({m, b, days:daysTo(b.exp), val:b.units * m.cost / m.pack}))).sort((a, b) => a.days - b.days);
const owed = p => p.age.reduce((a, b) => a + b, 0);
const good = () => S.bills.filter(b => !b.void);
const todayTotal = () => good().reduce((a, b) => a + b.total, 0);
/* GST is inside the MRP. Each medicine takes its rate from its HSN code, so one bill can carry several rates */
const rateOf = m => S.hsn.find(h => h.code === m.hsn)?.rate ?? 5;
function split(lines, total) { const gross = lines.reduce((a, x) => a + x[3], 0) || 1, by = {}; lines.forEach(x => { const v = x[3] * total / gross, o = by[x[2]] ??= {v:0, tx:0}; o.v += v; o.tx += v / (1 + x[2] / 100); }); const tx = Object.values(by).reduce((a, o) => a + o.tx, 0); return {by, tx, tax:total - tx}; }
const when = t => { const h = Math.floor(t / 60); return `${h % 12 || 12}:${String(t % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const reqFlow = () => S.mode === 'hospital' ? ['', 'New', 'Picking', 'Ready', 'Issued'] : ['', 'New', 'Packing', 'Ready to go', 'Dispatched'];
const nice = n => Number.isInteger(n) ? inr(n) : inr2(n);
function sums() {
  const c = S.cart, lines = c.lines.map(l => [l.id, l.units, rateOf(med(l.id)), lineAmt(med(l.id), l.units)]), gross = lines.reduce((a, x) => a + x[3], 0), who = c.cust != null ? S.people[c.cust] : null;
  const pct = c.coupon && gross > 500 ? Math.max(5, c.disc) : c.disc, pts = c.pts && who ? Math.min(who.pts || 0, Math.floor(gross * .5)) : 0, disc = gross * pct / 100 + pts, raw = gross - disc, net = S.set.round ? Math.round(raw) : Math.round(raw * 100) / 100;
  return {lines, gross, disc, pct, pts, net, tax:split(lines, net).tax};
}

/* ---------- Small pieces ---------- */
const row = (a, id, lead, b, small, right, extra = '') => `<button type="button" data-a="${a}" data-id="${id}">${lead}<span class="g"><b>${b}</b><small>${small}</small></span>${extra}<span class="r num">${right}</span></button>`;
const head = (t, p, right = '') => `<div class="head"><div><h1>${t}</h1><p>${p}</p></div>${right}</div>`;
const nil = (i, b, p, btn = '') => `<div class="empty">${ic(i, 34)}<b>${b}</b>${p}${btn ? `<br>${btn}` : ''}</div>`;
const expTag = d => d < 0 ? '<span class="tag red">Expired</span>' : d <= 30 ? `<span class="tag red">${d === 0 ? 'Expires today' : plural(d, 'day') + ' left'}</span>` : d <= 90 ? `<span class="tag amber">${plural(d, 'day')} left</span>` : '';
const schTag = m => m.sch === 'OTC' ? '' : `<span class="tag">Sch ${m.sch}</span>`;
function bars(data, name) {
  const max = Math.max(...data.map(d => d.v), 1), p = 10 ** Math.floor(Math.log10(max)), top = [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map(x => x * p).find(x => x >= max);
  const c = n => n >= 1e7 ? n/1e7 + ' Cr' : n >= 1e5 ? +(n/1e5).toFixed(2) + ' L' : n >= 1e4 ? +(n/1e3).toFixed(1) + 'K' : nf0.format(n);
  return `<div class="chart" role="group" aria-label="${name}"><div class="grid">${[1, .5, 0].map(f => `<span style="top:${(1 - f) * 100}%"><i>₹${c(top * f)}</i></span>`).join('')}</div><div class="bars ${data.length > 7 ? 'dense' : ''}">${data.map(d => `<button type="button" data-tip="${inr(d.v)}" data-sub="${d.t}" aria-label="${d.t}: ${inr(d.v)}"><b style="height:${d.v / top * 100}%"></b><small>${d.l}</small></button>`).join('')}</div></div>`;
}
const hbars = rows => { const max = Math.max(...rows.map(r => r[1])); return `<div class="hb">${rows.map(([l, v]) => `<div><span>${esc(l)}</span><i style="width:${v / max * 100}%"></i><span class="num">${inrS(v)}</span></div>`).join('')}</div>`; };
function horizon() {
  const cols = Array.from({length:12}, (_, i) => []);
  S.meds.forEach(m => m.batches.forEach(b => { if (!b.units || daysTo(b.exp) < 0) return; const e = fromIso(b.exp), i = (e.getFullYear() - NOW.getFullYear()) * 12 + e.getMonth() - NOW.getMonth(); if (i < 12) cols[i].push({m, b, v:b.units * m.cost / m.pack}); }));
  const max = Math.max(...cols.map(c => c.reduce((a, x) => a + x.v, 0)), 1);
  return `<div class="hz">${cols.map((c, i) => `<div class="m${i}">${c.sort((a, b) => a.v - b.v).map(x => `<button type="button" data-a="med" data-id="${x.m.id}" style="flex:0 1 ${Math.max(5, x.v / max * 88)}%" data-tip="${esc(x.m.name)}" data-sub="Batch ${x.b.no}, ${qty(x.m, x.b.units)}, ${inr(x.v)}" aria-label="${esc(x.m.name)}, batch ${x.b.no}, expires ${fExp(x.b.exp)}"></button>`).join('')}</div>`).join('')}</div>
  <div class="hzl">${cols.map((_, i) => `<span>${new Date(NOW.getFullYear(), NOW.getMonth() + i, 1).toLocaleDateString('en-IN', {month:'short'})}</span>`).join('')}</div>`;
}

/* ---------- Views ---------- */
const V = {
  today() {
    const days = ui.range === 'today' ? 0 : +ui.range, t = todayTotal(); let total, prev, cmp, data, n;
    if (!days) {
      const h = Array.from({length:9}, (_, i) => good().filter(b => Math.floor(b.t / 60) === i + 9).reduce((a, b) => a + b.total, 0));
      total = t; n = good().length; prev = S.days.at(-7).total * .76; cmp = `this time last ${NOW.toLocaleDateString('en-IN', {weekday:'long'})}`;
      data = h.map((v, i) => ({v, l:`${(i + 8) % 12 + 1}${i < 3 ? 'am' : 'pm'}`, t:`${(i + 8) % 12 + 1} to ${(i + 9) % 12 + 1} ${i < 2 ? 'am' : 'pm'}`}));
    } else {
      const cur = [...S.days.slice(-(days - 1)), {d:iso(NOW), total:t, bills:good().length}], old = S.days.slice(-(days * 2 - 1), -(days - 1));
      total = cur.reduce((a, d) => a + d.total, 0); n = cur.reduce((a, d) => a + d.bills, 0); prev = old.reduce((a, d) => a + d.total, 0); cmp = `the ${days} days before`;
      data = cur.map((d, i) => ({v:d.total, l:days === 7 ? fDate(d.d, {weekday:'short'}) : i % 6 === 0 ? fDate(d.d) : '', t:fDate(d.d, {weekday:'short', day:'numeric', month:'short'}) + (i === cur.length - 1 ? ' so far' : '')}));
    }
    const ch = (total / prev - 1) * 100, cash = good().reduce((a, b) => a + payPart(b, 'Cash'), 0), todo = needs();
    const fast = S.meds.filter(m => m.sold && !m.off).map(m => ({m, left:avail(m) / m.pack / (m.sold / 30)})).sort((a, b) => a.left - b.left).slice(0, 5);
    return `<div class="wrap">${head(`Good evening, ${esc(sess.name.split(' ')[0])}`, `${NOW.toLocaleDateString('en-IN', {weekday:'long', day:'numeric', month:'long'})}, ${M.place}`)}
    <section class="hero"><div>${seg('range', [['today', 'Today'], ['7', '7 days'], ['30', '30 days']], ui.range)}<h2>${S.mode === 'hospital' ? 'OPD sales' : 'Sales'}</h2><p class="big" data-glide="${total}">${inr(total)}</p><p class="delta ${ch < 0 ? 'down' : ''}">${ch < 0 ? 'Down' : 'Up'} ${Math.abs(ch).toFixed(0)}% on ${cmp}</p>
      <dl class="trio"><div><dt>Bills</dt><dd>${nf0.format(n)}</dd></div><div><dt>Average bill</dt><dd>${inr(total / n)}</dd></div><div><dt>Cash today</dt><dd>${inr(cash)}</dd></div></dl></div>${bars(data, 'Sales over time')}</section>
    <div class="cols"><div class="stack">
      <section class="card"><header><h2>Needs you today</h2><span class="muted">${todo.length || 'Nothing'} open</span></header><div class="rows">${todo.map(x => `<button type="button" data-a="${x.a}" data-v="${x.v || ''}" data-id="${x.id ?? ''}"><span class="dot ${x.c}">${ic(x.i)}</span><span class="g"><b>${x.b}</b><small>${x.s}</small></span><span class="link">${x.do}</span></button>`).join('') || nil('check', 'All clear', 'Nothing is waiting for you.')}</div></section>
      <section class="card"><header><h2>Stock expiring over the next 12 months</h2><button class="link" type="button" data-a="go" data-v="expiry">Open expiry</button></header>${horizon()}</section>
    </div><div class="stack">
      <section class="card"><header><h2>Running out first</h2></header><div class="rows">${fast.map(({m, left}) => row('med', m.id, glyph(m), esc(m.name), `${qty(m, avail(m))} left`, `${Math.max(0, Math.floor(left))} days`)).join('')}</div></section>
      <section class="card"><header><h2>Latest bills</h2><button class="link" type="button" data-a="go" data-v="sales">All sales</button></header><div class="rows">${S.bills.slice(-5).reverse().map(b => row('receipt', b.no, `<span class="dot">${ic(b.pay === 'Khata' ? 'khata' : 'bill')}</span>`, esc(b.who), `No. ${b.no}, ${when(b.t)}, ${b.pay}`, inr(b.total), b.void ? '<span class="tag red">Cancelled</span>' : '')).join('')}</div></section>
    </div></div></div>`;
  },
  bill() {
    return `<div class="pos"><section class="pick" aria-label="Find medicines"><label class="field">${ic('search')}<span class="sr">Search medicine</span><input id="posq" type="search" placeholder="Medicine, salt or rack" autocomplete="off" value="${esc(ui.posQ)}"><kbd class="hide-s">/</kbd><button class="scanbtn press" type="button" data-a="scan" aria-label="Scan a barcode">${ic('scan', 24)}</button></label><div class="tiles" id="tiles">${tiles()}</div></section><aside class="bill" data-bill aria-label="Current bill">${billHTML()}</aside></div>
    <button class="billbar press ${S.cart.lines.length ? 'on' : ''}" type="button" data-a="billsheet"><span data-count></span><span>View bill</span></button>`;
  },
  expiry() {
    const all = expiring(90), dead = all.filter(x => x.days < 0), soon = all.filter(x => x.days >= 0), sum = a => a.reduce((n, x) => n + x.val, 0);
    return `<div class="wrap">${head('Expiry', soon.length ? `${inrS(sum(soon))} of stock expires in the next 90 days` : 'Nothing expires in the next 90 days', dead.length ? `<button class="btn" type="button" data-a="returnall">Return all expired</button>` : '')}
    <section class="card"><header><h2>Each block is one batch. Taller means more money.</h2></header>${horizon()}<div class="legend" style="margin-top:16px"><span><i style="background:var(--now)"></i>This month</span><span><i style="background:var(--soon)"></i>Next two months</span><span><i style="background:var(--later)"></i>Later</span></div></section>
    ${dead.length ? `<section class="card"><header><h2>Expired, blocked from billing</h2></header><div class="rows">${dead.map(exRow).join('')}</div></section>` : ''}
    <section class="card"><header><h2>Sell or return first</h2></header><div class="rows">${soon.map(exRow).join('') || nil('check', 'Nothing at risk', 'Batches will appear here 90 days before they expire.')}</div></section></div>`;
  },
  requests() {
    const f = reqFlow(), open = S.reqs.filter(r => r.st < 4).length;
    return `<div class="wrap">${head(M.reqLabel, open ? `${plural(open, S.mode === 'hospital' ? 'indent' : 'order')} still open` : 'All done for today')}
    <div class="board">${[1, 2, 3, 4].map(s => { const js = S.reqs.filter(r => r.st === s); return `<section class="col"><h2>${f[s]}<span>${js.length}</span></h2><div>${js.map(j => `<button class="job press" type="button" data-a="job" data-id="${j.id}"><b>${esc(j.who)}</b><small>${esc(j.by)}, ${j.at}</small><span class="f"><span>${plural(j.lines.length, 'medicine')}</span>${j.tag ? `<span class="tag red">${j.tag}</span>` : `<span class="muted num">${j.no}</span>`}</span></button>`).join('') || '<p class="nil">Nothing here</p>'}</div></section>`; }).join('')}</div></div>`;
  }
};
/* Age of the oldest bill still unpaid: payments clear the oldest bills first */
const daysAgo = p => { let left = owed(p), age = 0; for (const l of p.log.filter(l => l.t === 'Credit bill').sort((a, b) => a.d < b.d ? 1 : -1)) { if (left <= 0) break; age = -daysTo(l.d); left -= l.amt; } return age; };
const exRow = x => `<div>${glyph(x.m)}<span class="g"><b>${esc(x.m.name)}</b><small>Batch ${x.b.no}, ${qty(x.m, x.b.units)}, worth ${inr(x.val)}</small></span><span class="hide-s">${expTag(x.days)}</span><button class="btn sm" type="button" data-a="return" data-id="${x.m.id}" data-v="${x.b.no}">Return</button></div>`;
function needs() {
  const n = [], ex = expiring(S.set.expDays), dead = ex.filter(x => x.days < 0), soon = ex.filter(x => x.days >= 0), low = suggestions().map(x => x.m), late = S.people.filter(p => p.age[2] > 0), po = S.pos.find(p => p.st === 'Arriving today'), nw = S.reqs.filter(r => r.st === 1), sum = a => a.reduce((q, x) => q + x.val, 0);
  if (nw.length) n.push({a:'go', v:'requests', c:'', i:'requests', b:`${plural(nw.length, S.mode === 'hospital' ? 'new indent' : 'new order')} to pick`, s:nw.map(r => esc(r.who)).slice(0, 3).join(', '), do:'Pick'});
  if (dead.length) n.push({a:'go', v:'expiry', c:'red', i:'expiry', b:`${plural(dead.length, 'expired batch', 'expired batches')} on the shelf`, s:`${dead.map(x => esc(x.m.name)).join(', ')}. Billing is already blocked.`, do:'Return'});
  if (soon.length) n.push({a:'go', v:'expiry', c:'amber', i:'expiry', b:`${plural(soon.length, 'batch', 'batches')} expiring within ${S.set.expDays} days`, s:`${inr(sum(soon))} at cost can still be returned`, do:'Review'});
  if (low.length) n.push({a:'go', v:'buy', c:'amber', i:'stock', b:`${plural(low.length, 'medicine')} to reorder`, s:low.map(m => esc(m.name)).slice(0, 3).join(', '), do:'Order'});
  n.push(...opsNeeds());
  if (po) n.push({a:'receive', id:po.no, c:'', i:'buy', b:`Delivery due from ${po.sup}`, s:`Order ${po.no}, ${plural(po.lines.length, 'medicine')}`, do:'Receive'});
  if (late.length && M.nav.includes('khata')) n.push({a:'go', v:'khata', c:'red', i:'khata', b:`${plural(late.length, 'account')} over 60 days late`, s:`${inr(late.reduce((a, p) => a + p.age[2], 0))} to collect`, do:'Collect'});
  n.push(...moreNeeds());
  return n.filter(x => x.a === 'go' ? M.nav.includes(x.v) : can(NEED[x.a]));
}
function stockList() {
  if (ui.stk !== 'meds') return ui.stk === 'batch' ? batchList() : moveList();
  const q = ui.stockQ.trim().toLowerCase(), F = {all:() => 1, low:isLow, soon:m => m.batches.some(b => b.units && daysTo(b.exp) <= 90), H1:m => m.sch === 'H1', off:m => m.off}[ui.stockF];
  const l = S.meds.filter(m => (ui.stockF === 'off' ? m.off : !m.off) && F(m) && (!q || [m.name, m.mol, m.rack, m.cat, ean(m.id), ...m.batches.map(b => b.no)].join(' ').toLowerCase().includes(q))).sort((a, b) => (b.added || 0) - (a.added || 0));
  if (!l.length) return nil('search', 'No match', 'Try a salt name, a rack or a batch number.', '<button class="btn" type="button" data-a="stockclear">Clear filters</button>');
  return `<div class="tbl"><table><thead><tr><th>Medicine</th><th class="hide-s">Rack</th><th>In stock</th><th class="hide-s">Next expiry</th><th class="n">${S.mode === 'wholesale' ? 'Trade rate' : 'MRP'}</th></tr></thead><tbody>${l.map(m => { const b = live(m)[0], p = packs(m); return `<tr data-a="med" data-id="${m.id}" tabindex="0"><td><span class="who">${glyph(m)}<span><b>${esc(m.name)}</b><small>${esc(m.cat)}</small></span></span></td><td class="hide-s">${m.rack}</td><td><span class="num">${qty(m, avail(m))}</span><div class="lvl ${isLow(m) ? 'low' : ''}"><i style="width:${Math.min(100, p / (m.min * 3) * 100)}%"></i></div></td><td class="hide-s">${b ? fExp(b.exp) : '–'} ${b ? expTag(daysTo(b.exp)) : ''}</td><td class="n">${inr2(m.price)}</td></tr>`; }).join('')}</tbody></table></div>`;
}
const waiting = p => p.st !== 'Received' && p.st !== 'Cancelled';
const suggestions = () => S.meds.filter(m => !m.off && isLow(m) && !S.pos.some(p => waiting(p) && p.lines.some(([id]) => id === m.id))).map(m => ({m, q:Math.max(m.min, Math.ceil((m.sold * 1.2 - packs(m)) / 5) * 5)}));
function buySuggest() {
  const s = suggestions(); if (!s.length) return `<section class="card">${nil('check', 'Nothing to order', 'Every medicine is above its reorder level or already on order.', '<button class="btn" type="button" data-a="buytab" data-v="orders">See orders</button>')}</section>`;
  return S.sups.map(sup => { const l = s.filter(x => x.m.sup === sup); if (!l.length) return ''; const t = l.reduce((a, x) => a + x.q * x.m.cost, 0);
    return `<section class="card"><header><div><h2>${esc(sup)}</h2><p class="muted">Enough for about 36 days at the current pace</p></div><div class="acts"><button class="btn" type="button" data-a="pickfor" data-v="${esc(sup)}">Change supplier</button><button class="btn pri" type="button" data-a="order" data-v="${esc(sup)}">Order ${inrS(t)}</button></div></header><div class="rows">${l.map(x => row('med', x.m.id, glyph(x.m), esc(x.m.name), `${qty(x.m, avail(x.m))} left, sells ${nf0.format(x.m.sold)} a month`, `+ ${nf0.format(x.q)}`)).join('')}</div></section>`; }).join('');
}
const poVal = p => (p.recv || p.lines).reduce((a, [id, q]) => a + q * med(id).cost, 0);
function buyOrders() { return `<section class="card"><div class="rows">${S.pos.map(p => row(p.st === 'Received' || p.st === 'Cancelled' ? 'po' : 'receive', p.no, `<span class="dot">${ic('buy')}</span>`, esc(p.sup), `Order ${p.no}, ${fDate(p.d)}, ${plural(p.lines.length, 'medicine')}`, inrS(poVal(p)), `<span class="tag ${{Received:'ok', Sent:'', Cancelled:''}[p.st] ?? 'amber'}">${p.st}</span>`)).join('')}</div></section>`; }


/* ---------- Reports ---------- */
const csvBtn = v => `<button class="btn sm" type="button" data-a="csv" data-v="${v}">Download CSV</button>`;
function byCat(f) { const o = {}; S.meds.forEach(m => o[m.cat] = (o[m.cat] || 0) + f(m)); return Object.entries(o).sort((a, b) => b[1] - a[1]); }
function repSales() {
  const d = [...S.days.slice(-29), {d:iso(NOW), total:todayTotal()}], top = [...S.meds].sort((a, b) => b.sold * b.price - a.sold * a.price).slice(0, 8), pay = {}; good().forEach(b => METHODS.forEach(k => { const v = payPart(b, k); if (v) pay[k] = (pay[k] || 0) + v; }));
  const span = {day:() => d.map((x, i) => ({v:x.total, l:i % 6 === 0 ? fDate(x.d) : '', t:fDate(x.d, {weekday:'short', day:'numeric', month:'short'})})), month:() => months().slice(-12).map(x => ({v:x.v, l:x.d.toLocaleDateString('en-IN', {month:'short'}), t:x.d.toLocaleDateString('en-IN', {month:'long', year:'numeric'}) + (x.now ? ' so far' : '')})), year:() => years()}[ui.span](), sum = span.reduce((a, x) => a + x.v, 0);
  return `<section class="card"><header><h2>${{day:'Last 30 days', month:'Last 12 months', year:'By financial year'}[ui.span]}, ${inrS(sum)}</h2><div class="acts">${seg('span', [['day', 'Daily'], ['month', 'Monthly'], ['year', 'Yearly']], ui.span)}${csvBtn('sales')}</div></header>${bars(span, 'Sales over time')}</section>
  <div class="cols"><section class="card"><header><h2>Best sellers by value, 30 days</h2></header><div class="tbl"><table><thead><tr><th>Medicine</th><th class="n hide-s">Packs</th><th class="n">Sales</th></tr></thead><tbody>${top.map(m => `<tr data-a="med" data-id="${m.id}" tabindex="0"><td><span class="who">${glyph(m, 34)}<b>${esc(m.name)}</b></span></td><td class="n hide-s">${nf0.format(m.sold)}</td><td class="n">${inrS(m.sold * m.price)}</td></tr>`).join('')}</tbody></table></div></section>
  <div class="stack"><section class="card"><header><h2>How people paid today</h2></header>${hbars(Object.entries(pay).sort((a, b) => b[1] - a[1]))}</section><section class="card"><header><h2>Sales by category</h2></header>${hbars(byCat(m => m.sold * m.price))}</section></div></div>`;
}
function repStock() { const u = m => m.batches.reduce((a, b) => a + b.units, 0) / m.pack, c = byCat(m => u(m) * m.cost), t = c.reduce((a, x) => a + x[1], 0), s = S.meds.reduce((a, m) => a + u(m) * m.price, 0); return `<section class="card"><dl class="figs"><div><dt>At cost</dt><dd>${inrS(t)}</dd></div><div><dt>At selling price</dt><dd>${inrS(s)}</dd></div><div><dt>Below reorder level</dt><dd>${S.meds.filter(isLow).length}</dd></div></dl></section><section class="card"><header><h2>Value at cost by category</h2>${csvBtn('stock')}</header>${hbars(c)}</section>`; }

function repAll() { return `<section class="card"><p class="muted" style="margin-bottom:18px">Every report from your current app, in four groups instead of one long menu.</p><div class="rep">${Object.entries(REPORT_LIST).map(([g, l]) => { const on = Object.entries(l).filter(([, to]) => M.nav.includes(to.split(':')[0])); return on.length ? `<section><h3>${g}</h3>${on.map(([n]) => `<button type="button" data-a="openrep" data-v="${n}">${n}${ic('right', 16)}</button>`).join('')}</section>` : ''; }).join('')}</div></section>`; }

/* ---------- Billing ---------- */
const posList = () => { const q = ui.posQ.trim().toLowerCase(); return S.meds.filter(m => !m.off).filter(m => !q || [m.name, m.mol, m.rack].join(' ').toLowerCase().includes(q)).sort((a, b) => q ? (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)) || b.sold - a.sold : (b.added || 0) - (a.added || 0) || b.sold - a.sold).slice(0, 24); };
function tiles() {
  const l = posList(); if (!l.length) return `<div style="grid-column:1/-1">${nil('search', 'No medicine found', 'Check the spelling, or search by salt.', '<button class="btn" type="button" data-a="newmed" data-v="typed">Add as a new medicine</button>')}</div>`;
  return l.map((m, i) => { const a = avail(m); return `<button class="tile press ${ui.posQ && i === ui.cur ? 'cur' : ''}" type="button" data-a="add" data-id="${m.id}" ${a ? '' : 'disabled'}>${glyph(m, 44)}<b>${esc(m.name)}</b><span class="f"><span>${m.rack} · ${a ? qty(m, Math.floor(a / m.pack) * m.pack || a) : 'Out of stock'}</span><strong class="num">₹${m.price}</strong></span></button>`; }).join('');
}
function billHTML(sheet) {
  const c = S.cart, s = sums();
  return `<div class="bh"><h2>Bill ${S.nextBill}</h2>${c.lines.length ? '<button class="btn sm" type="button" data-a="clearbill">Clear</button>' : ''}</div>
  <div class="lines">${c.lines.map(l => { const m = med(l.id), op = ui.open === l.id, loose = l.units % m.pack, full = Math.floor(l.units / m.pack), b = fefo(m, l.units);
    return `<div class="line ${op ? 'open' : ''}"><button class="lt" type="button" data-a="openline" data-id="${l.id}" aria-expanded="${op}">${glyph(m)}<span><b>${esc(m.name)}</b><small>${qty(m, l.units)} ${m.sch === 'OTC' ? '' : `· Sch ${m.sch}`}${m.deal ? ` · ${freePacks(m, l.units) ? `${freePacks(m, l.units)} free` : 'buy 10, get 1 free'}` : ''}</small></span><span class="r num">${inr2(lineAmt(m, l.units))}</span></button>
    ${op ? `<div class="cut">${hasLoose(m) ? `<p>Tap the strip to sell loose ${m.form === 'cap' ? 'capsules' : 'tablets'}</p>${strip(m, loose, {size:m.pack > 15 || m.pack === 14 ? 30 : 38, act:'loose', id:m.id, label:i => `${i} loose`})}` : ''}
      <div class="rowx"><div class="step"><button class="round press" type="button" data-a="pk" data-id="${m.id}" data-n="-1" aria-label="One less">${ic('minus')}</button><output class="num">${full} ${unit(m, full)}</output><button class="round press" type="button" data-a="pk" data-id="${m.id}" data-n="1" aria-label="One more">${ic('plus')}</button></div><button class="btn sm" type="button" data-a="rm" data-id="${m.id}">Remove</button></div>
      <p>From ${b.map(x => `batch ${x.no}, expires ${fExp(x.exp)}`).join(' and ')}</p></div>` : ''}</div>`; }).join('') || nil('bill', 'Ready for the next customer', 'Tap a medicine, or press / and type its name.')}</div>
  <div class="sum"><div class="l"><span>${M.party}</span><button class="link" type="button" data-a="custpick">${c.cust != null ? `${esc(S.people[c.cust].name)}, change` : 'Add'}</button></div><div class="l"><span>Discount</span>${seg('disc', [0, 5, 10, 15].filter(x => x <= S.set.maxDisc).map(x => [String(x), x ? x + '%' : 'None']), String(c.disc))}</div>${s.disc ? `<div class="l"><span>You save them</span><span class="num">${inr2(s.disc)}</span></div>` : ''}<div class="l"><span>Includes GST</span><span class="num">${inr2(s.tax)}</span></div>
  <div class="tot"><span>To pay</span><b data-total></b></div><button class="btn pri big" type="button" data-a="pay" ${c.lines.length ? '' : 'disabled'}>Take payment</button></div>`;
}
let lastTotal = 0;
function drawBill() {
  const s = sums(), n = S.cart.lines.length;
  $$('[data-bill]').forEach(el => { const y = $('.lines', el)?.scrollTop || 0; el.innerHTML = billHTML(); $('.lines', el).scrollTop = y; const t = $('[data-total]', el); t._v = lastTotal; t.textContent = nice(lastTotal); glide(t, s.net, nice); placeThumbs(el); });
  lastTotal = s.net; const bar = $('.billbar'); if (bar) { bar.classList.toggle('on', n > 0); $('[data-count]', bar).textContent = `${plural(n, 'item')}, ${inr(s.net)}`; }
}
function setUnits(id, u) { const m = med(id), l = S.cart.lines.find(x => x.id === id), a = avail(m); if (u > a) { toast(`Only ${qty(m, a)} in stock`); u = a; } if (u <= 0) { S.cart.lines = S.cart.lines.filter(x => x !== l); ui.open = null; } else l.units = u; drawBill(); }
function add(id) { const m = med(id), l = S.cart.lines.find(x => x.id === id), step = Math.min(m.pack, avail(m)); ui.open = id; if (l) setUnits(id, l.units + m.pack); else { S.cart.lines.push({id, units:step}); drawBill(); $$('[data-bill] .lines').forEach(x => x.scrollTo({top:1e5, behavior:'smooth'})); } }
const needRx = () => S.mode === 'wholesale' ? [] : S.cart.lines.filter(l => med(l.id).sch !== 'OTC');
const strict = () => needRx().some(l => med(l.id).sch !== 'H'), onlyX = () => needRx().some(l => med(l.id).sch === 'X');
/* ---------- Sheets, toast, undo ---------- */
const dlg = $('#sheet'); let closing = 0;
function sheet(t, sub, body, foot = '', cls = '') {
  stopCam();
  const was = dlg.open && dlg.classList.contains('in'), top = was ? $('.sb', dlg)?.scrollTop : 0; clearTimeout(closing);
  dlg.innerHTML = `<div class="sh"><div><h2 id="sht">${t}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button class="round press" type="button" data-a="close" aria-label="Close">${ic('x')}</button></div>${cls === 'bill' ? body : `<div class="sb">${body}</div>${foot ? `<div class="sf">${foot}</div>` : ''}`}`;
  dlg.setAttribute('aria-labelledby', 'sht'); dlg.style.transform = '';
  prune(dlg); if (!dlg.open) { dlg.showModal(); dlg.offsetWidth; } dlg.classList.add('in'); placeThumbs(dlg); if (was && $('.sb', dlg)) $('.sb', dlg).scrollTop = top;
}
function shut() { stopCam(); if (!dlg.open) return; dlg.classList.remove('in'); dlg.style.transform = ''; clearTimeout(closing); closing = setTimeout(() => dlg.close(), calm.matches ? 0 : 280); }
dlg.addEventListener('cancel', e => { e.preventDefault(); shut(); });
/* Phone: the sheet follows the finger and closes on a flick */
let drag = null;
dlg.addEventListener('pointerdown', e => { if (innerWidth > 760 || !e.target.closest('.sh') || e.target.closest('button')) return; drag = {y:e.clientY, t:performance.now(), d:0}; dlg.setPointerCapture(e.pointerId); dlg.style.transition = 'none'; });
dlg.addEventListener('pointermove', e => { if (!drag) return; drag.d = e.clientY - drag.y; dlg.style.transform = `translateY(${drag.d > 0 ? drag.d : drag.d / 6}px)`; });
const drop = () => { if (!drag) return; const v = drag.d / (performance.now() - drag.t); dlg.style.transition = ''; if (drag.d > 130 || v > .6) shut(); else dlg.style.transform = ''; drag = null; };
dlg.addEventListener('pointerup', drop); dlg.addEventListener('pointercancel', drop);
let tt; function toast(msg, undo) { const t = $('#toast'); $('span', t).textContent = msg; $('button', t).textContent = undo ? 'Undo' : ''; if (undo) audit(msg); else snap = null; t.classList.add('in'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('in'), undo ? 6500 : 2600); }
const keep = () => snap = structuredClone(S);

function medSheet(id) {
  const m = med(id), l = live(m), a = avail(m), left = m.sold ? Math.floor(a / m.pack / (m.sold / 30)) : null, onOrder = S.pos.some(p => waiting(p) && p.lines.some(([x]) => x === m.id));
  sheet(esc(m.name), esc(m.mol), `<div class="center" style="padding:8px 0">${hasLoose(m) ? strip(m, l[0] ? (l[0].units % m.pack || m.pack) : 0, {size:m.pack > 15 || m.pack === 14 ? 32 : 42}) : glyph(m, 130)}${hasLoose(m) && l[0] ? `<p class="muted">${l[0].units % m.pack ? 'The open strip on the shelf' : 'Next strip to sell'}, batch ${l[0].no}</p>` : ''}<div class="chips">${schTag(m)}<span class="tag">Rack ${m.rack}</span><span class="tag">HSN ${m.hsn}, GST ${rateOf(m)}%</span></div></div>
  <dl class="figs" style="grid-template-columns:repeat(3,1fr)"><div><dt>In stock</dt><dd>${nf0.format(Math.floor(a / m.pack))}<small>${a % m.pack ? `and ${a % m.pack} loose` : unit(m)}</small></dd></div><div><dt>Will last</dt><dd>${left ?? '–'}<small>${left == null ? (m.added ? 'no sales yet' : 'no sales in 30 days') : 'days'}</small></dd></div><div><dt>${S.mode === 'wholesale' ? 'Trade rate' : 'MRP'}</dt><dd>₹${m.price}${can('reports') ? `<small>margin ${Math.round((1 - m.cost / m.price) * 100)}%</small>` : ''}</dd></div></dl>
  <div><div class="hrow"><h3>Batches</h3><button class="link" type="button" data-a="addbatch" data-id="${m.id}">Add a batch</button></div><div class="rows">${[...m.batches].filter(b => b.units).sort((x, y) => x.exp < y.exp ? -1 : 1).map(b => `<button type="button" data-a="batch" data-id="${m.id}" data-v="${esc(b.no)}"><span class="g"><b>${esc(b.no)}</b><small>Expires ${fDate(b.exp, {day:'numeric', month:'short', year:'numeric'})}</small></span>${expTag(daysTo(b.exp))}<span class="r num">${qty(m, b.units)}</span></button>`).join('') || '<p class="muted">No stock left.</p>'}</div></div><div><h3>Barcode</h3><div class="code">${barcode(ean(m.id))}</div></div>`,
  `<button class="btn" type="button" data-a="editmed" data-id="${m.id}">Edit</button><button class="btn" type="button" data-a="ordermed" data-id="${m.id}" ${onOrder ? 'disabled' : ''}>${onOrder ? 'On order' : 'Order more'}</button>${M.nav.includes('bill') ? `<button class="btn pri" type="button" data-a="billmed" data-id="${m.id}" ${a ? '' : 'disabled'}>Add to bill</button>` : ''}`);
}
function personSheet(id) {
  const p = S.people[id], o = owed(p);
  sheet(esc(p.name), `${o ? `Owes ${inr(o)}` : 'Nothing due'}${p.phone ? `, ${esc(p.phone)}` : ''}`, `<dl class="figs" style="grid-template-columns:repeat(3,1fr)"><div><dt>0 to 30 days</dt><dd>${inrS(p.age[0])}</dd></div><div><dt>31 to 60</dt><dd>${inrS(p.age[1])}</dd></div><div><dt>Over 60</dt><dd>${inrS(p.age[2])}</dd></div></dl>
  <div><h3>Credit limit</h3><p class="muted">${o > p.limit ? `${inr(o - p.limit)} over the limit. New credit bills are blocked.` : `${inr(p.limit - o)} left of ${inr(p.limit)}`}${p.adv ? `. ${inr(p.adv)} store credit to use` : ''}${p.pts ? `. ${plural(p.pts, 'loyalty point')}` : ''}</p><div class="lvl wide ${o > p.limit * .85 ? 'low' : ''}"><i style="width:${Math.min(100, o / p.limit * 100)}%"></i></div><div class="inline" data-need="credit"><label class="f"><span class="sr">New credit limit</span><input id="lim" inputmode="numeric" value="${p.limit}"></label><button class="btn" type="button" data-a="limit" data-id="${id}">Change limit</button></div></div>
  ${o ? `<div class="two"><label class="f">Amount received<input id="amt" inputmode="numeric" value="${o}"></label><label class="f">Paid by<select id="amtby">${['Cash', 'UPI', 'Card', 'Bank transfer'].map(x => `<option>${x}</option>`).join('')}</select></label></div>` : ''}<p class="err" id="amterr" role="alert"></p><div><h3>History</h3><div class="rows">${[...p.log].sort((a, b) => a.d < b.d ? 1 : -1).map(l => `<div><span class="g"><b>${esc(l.t)}${l.no ? ` ${l.no}` : ''}</b><small>${fDate(l.d, {day:'numeric', month:'short', year:'numeric'})}</small></span><span class="r num">${inr(l.amt)}</span></div>`).join('') || '<p class="muted">No entries yet.</p>'}</div></div>`,
  `<button class="btn" type="button" data-a="stmt" data-id="${id}">Statement</button>${o ? `<button class="btn" type="button" data-a="remind" data-id="${id}">Copy reminder</button><button class="btn pri" type="button" data-a="settle" data-id="${id}">Record payment</button>` : ''}`);
}
function jobSheet(id) {
  const j = S.reqs[id], f = reqFlow(), next = ['', 'Start picking', 'Mark ready', S.mode === 'hospital' ? 'Issue to ward' : 'Dispatch and bill', ''][j.st], all = j.lines.every(l => l.ok), val = j.lines.reduce((a, l) => a + l.packs * med(l.id).price, 0);
  sheet(esc(j.who), `${j.no}, ${f[j.st].toLowerCase()}`, `<p class="muted">${esc(j.by)}, asked at ${j.at}. Worth ${inrS(val)}.</p>${overLimit(j, val)}<div><h3>${j.st === 2 ? 'Tap each medicine as you pick it' : 'Pick list, in rack order'}</h3><div class="rows">${[...j.lines].sort((a, b) => med(a.id).rack < med(b.id).rack ? -1 : 1).map(l => { const m = med(l.id), u = l.packs * m.pack, ok = avail(m) >= u, b = fefo(m, u)[0]; return `<button type="button" ${j.st === 2 ? `data-a="tick" data-id="${id}" data-v="${l.id}" aria-pressed="${l.ok}"` : `data-a="med" data-id="${m.id}"`}>${l.ok ? `<span class="dot">${ic('check')}</span>` : glyph(m, 38)}<span class="g"><b>${esc(m.name)}</b><small>Rack ${m.rack}${b ? `, batch ${b.no}, expires ${fExp(b.exp)}` : ''}</small>${j.st < 4 && !ok ? `<span class="tag red">Only ${qty(m, avail(m))} in stock</span>` : ''}</span><span class="r num">${nf0.format(l.packs)}</span></button>`; }).join('')}</div></div>`,
  j.st === 3 && !can('sell') ? `<p class="muted">Ready. ${S.mode === 'wholesale' ? 'The cashier or a manager makes the bill and dispatches it.' : 'The cashier or a manager issues it to the ward.'}</p>` : next ? `<button class="btn pri big" type="button" data-a="advance" data-id="${id}" ${j.st === 2 && !all ? 'disabled' : ''}>${j.st === 2 && !all ? `${j.lines.filter(l => l.ok).length} of ${j.lines.length} picked` : next}</button>` : '');
}
function poSheet(no, recv) {
  const p = S.pos.find(x => x.no == no);
  sheet(recv ? 'Receive delivery' : `Order ${p.no}`, `${esc(p.sup)}, order ${p.no}`, `${p.lines.map(([id, q], i) => { const m = med(id); return `<div class="stack" style="gap:12px"><div class="who">${glyph(m)}<span><b>${esc(m.name)}</b><small>Ordered ${nf0.format(q)} ${unit(m, q)}</small></span></div>${recv ? `<div style="display:grid;grid-template-columns:.8fr 1fr 1.25fr;gap:9px"><label class="f">Received<input inputmode="numeric" id="rq${i}" value="${q}"></label><label class="f">Batch<input id="rb${i}" value="${String.fromCharCode(75 + i)}${p.no}${i + 4}"></label><label class="f">Expiry<input type="month" id="re${i}" value="${monthEnd(20 + i * 3).slice(0, 7)}"></label></div>` : ''}</div>`; }).join('')}<p class="err" id="rerr" role="alert"></p><dl class="figs"><div><dt>Order value at cost</dt><dd>${inrS(poVal(p))}</dd></div></dl>`, recv ? `<button class="btn" type="button" data-a="cancelpo" data-id="${p.no}">Cancel order</button><button class="btn pri" type="button" data-a="grn" data-id="${p.no}">Add to stock</button>` : '');
}

/* ---------- Actions ---------- */
const A = {
  go:d => { shut(); go(d.v); }, close:shut, med:d => medSheet(+d.id), person:d => personSheet(+d.id), job:d => jobSheet(+d.id), receive:d => poSheet(d.id, true), po:d => poSheet(d.id, false),
  primary:() => { if (M.nav.includes('bill') && S.mode !== 'wholesale') { go('bill'); if (innerWidth > 760) $('#posq').focus(); } else go('requests'); },
  range:(d, el) => { segPick(el); ui.range = d.v; swap('.hero', V.today()); },
  stockf:d => { ui.stockF = d.v; $$('.chip').forEach(c => c.setAttribute('aria-pressed', c.dataset.v === d.v)); $('#stocklist').innerHTML = stockList(); }, stockclear:() => { ui.stockF = 'all'; ui.stockQ = ''; draw(); },
  span:d => { ui.span = d.v; retab(d.v); }, buytab:d => { ui.buy = d.v; retab(d.v); }, rep:d => { ui.rep = d.v; retab(d.v); }, gst:d => { ui.gst = +d.v; retab(d.v); },
  add:d => add(+d.id), openline:d => { ui.open = ui.open === +d.id ? null : +d.id; drawBill(); }, rm:d => setUnits(+d.id, 0),
  pk:d => { const l = S.cart.lines.find(x => x.id === +d.id); setUnits(l.id, l.units + d.n * med(l.id).pack); },
  loose:d => { const m = med(+d.id), l = S.cart.lines.find(x => x.id === m.id), cur = l.units % m.pack, full = l.units - cur, n = +d.n === cur ? cur - 1 : +d.n; setUnits(m.id, full + n); },
  disc:(d, el) => { S.cart.disc = +d.v; drawBill(); }, clearbill:() => { keep(); S.cart = newCart(); ui.open = null; drawBill(); toast('Bill cleared', true); },
  billsheet:() => { sheet(`Bill ${S.nextBill}`, '', '<div class="bill insheet" data-bill></div>', '', 'bill'); drawBill(); }, billmed:d => { shut(); if (view !== 'bill') go('bill'); add(+d.id); },
  newbill:() => { shut(); if (view === 'bill' && innerWidth > 760) setTimeout(() => $('#posq')?.focus(), 300); }, print:() => window.print(),
  receipt:d => { billView(+d.id); },
  return:d => { keep(); ret(+d.id, d.v); draw(true); toast('Marked for return to supplier', true); }, returnall:() => { keep(); expiring(-1).forEach(x => ret(x.m.id, x.b.no)); draw(true); toast('Expired stock marked for return', true); },
  order:d => { keep(); const l = suggestions().filter(x => x.m.sup === d.v).map(x => [x.m.id, x.q]); S.pos.unshift({no:S.nextPo++, sup:d.v, d:iso(NOW), st:'Sent', lines:l}); draw(true); toast(`Order created for ${d.v}`, true); },
  ordermed:d => { const m = med(+d.id); pickSup([[m.id, Math.max(m.min, Math.round(m.sold / 2), 1)]], m.sup); },
  pickfor:d => pickSup(suggestions().filter(x => x.m.sup === d.v).map(x => [x.m.id, x.q]), d.v),
  grn:d => {
    const p = S.pos.find(x => x.no == d.id), rows = p.lines.map(([id], i) => ({id, q:Number($('#rq' + i).value), b:$('#rb' + i).value.trim(), e:$('#re' + i).value})), bad = rows.find(r => !Number.isInteger(r.q) || r.q < 0 || !r.b || !/^\d{4}-\d\d$/.test(r.e));
    if (bad) { $('#rerr').textContent = `Check quantity, batch and expiry for ${med(bad.id).name}.`; return; }
    keep(); rows.forEach(r => { const [y, mo] = r.e.split('-').map(Number), m = med(r.id); if (r.q) { addBatch(m.batches, {no:r.b, exp:iso(new Date(y, mo, 0)), units:r.q * m.pack, sup:p.sup}); logMove(m, r.b, r.q * m.pack, 'Received', `Order ${p.no}`, p.sup); } }); p.recv = rows.map(r => [r.id, r.q]); p.st = 'Received'; billFrom(p); shut(); draw(true); toast('Added to stock. The invoice is ready to match.', true);
  },
  settle:d => { const p = S.people[+d.id], v = Number($('#amt').value.replace(/[,₹\s]/g, '')); if (!(v > 0) || v > owed(p)) { $('#amterr').textContent = `Enter an amount from ₹1 to ${inr(owed(p))}.`; return; } keep(); payoff(p, v); const no = S.nextRc++; p.log.push({d:iso(NOW), t:'Payment received', amt:-v, no}); S.rcpts.push({no, d:iso(NOW), t:1060, who:p.name, amt:v, how:$('#amtby').value, by:sess.name}); shut(); draw(true); toast(`${inr(v)} recorded from ${p.name}`, true); },
  remind:async d => { const p = S.people[+d.id], t = `Namaste ${p.name}, ${inr(owed(p))} is due on your account at ${M.name}. Please pay when convenient. Thank you.`; try { await navigator.clipboard.writeText(t); shut(); toast('Reminder copied'); } catch { const e = $('#amterr'); if (e) e.textContent = t; } },
  tick:d => { const l = S.reqs[+d.id].lines.find(x => x.id === +d.v); l.ok = !l.ok; jobSheet(+d.id); },
  advance:d => { const j = S.reqs[+d.id]; if (j.st === 3) { const s = j.lines.find(l => avail(med(l.id)) < l.packs * med(l.id).pack); if (s) return toast(`Not enough ${med(s.id).name}`); } keep(); j.st++;
    if (j.st === 4) { j.lines.forEach(l => take(med(l.id), l.packs * med(l.id).pack, S.mode === 'wholesale' ? 'Sale' : 'Issued', S.mode === 'wholesale' ? `Bill ${S.nextBill}` : j.no, j.who)); if (S.mode === 'wholesale') { const tot = Math.round(j.lines.reduce((a, l) => a + l.packs * med(l.id).price, 0)), p = S.people.find(x => x.name === j.who); const no = S.nextBill++; S.bills.push({no, t:1060, who:j.who, items:j.lines.map(l => { const m = med(l.id), u = l.packs * m.pack; return [l.id, u, rateOf(m), cost(m, u)]; }), total:tot, pay:'Khata', by:sess.role, rx:null}); if (p) onAccount(p, tot, no); } }
    draw(true); if (j.st === 2) jobSheet(+d.id); else { shut(); toast(`${j.who}: ${reqFlow()[j.st].toLowerCase()}`, true); } },
  openrep:d => { const [v, k, x] = Object.values(REPORT_LIST).map(g => g[d.v]).find(Boolean).split(':'); if (k) ui[k] = x; go(v, true); $('#view').scrollTop = 0; },
  csv:d => { const g = gstData(), out = {sales:[['Date', 'Sales'], ...S.days.slice(-29).map(x => [x.d, x.total]), [iso(NOW), todayTotal()]], gst:[['Section', 'Taxable', 'CGST', 'SGST', 'Total'], ...g.rows.map(([l, v, tx]) => [l, ...[tx, (v - tx) / 2, (v - tx) / 2, v].map(x => x.toFixed(2))])], stock:[['Medicine', 'Batch', 'Expiry', 'Units'], ...S.meds.flatMap(m => m.batches.map(b => [m.name, b.no, b.exp, b.units]))]}[d.v] || moreCsv(d.v) || opsCsv(d.v);
    const cell = v => { let s = String(v); if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + out.map(r => r.map(cell).join(',')).join('\n')], {type:'text/csv'})); a.download = `pharmahub-demo-${d.v}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast('CSV downloaded'); },
  undo:() => { if (!snap) return; S = states[S.mode] = snap; snap = null; syncM(); $('#toast').classList.remove('in'); draw(true); },
  switcher:() => sheet('Choose a business', `You stay signed in as ${roleOf().name.toLowerCase()}`, `<div class="shops">${Object.values(MODES).map(m => `<button class="press" type="button" data-a="mode" data-v="${m.key}" aria-pressed="${m.key === S.mode}"><span class="dot">${ic(m.icon)}</span><span><b>${m.label}</b><small>${m.name}</small></span></button>`).join('')}</div>`),
  mode:d => { shut(); setMode(d.v); signedAs(sess.role); go(M.nav[0], true); },
  settings:() => { shut(); go('settings'); },
  theme:(d, el) => { theme = d.v; setTheme(d.v); segPick(el); }, reset:() => { delete states[S.mode]; setMode(S.mode); signedAs(sess.role); shut(); go(M.nav[0], true); toast('Demo reset'); },
  more:() => sheet('More', '', `<div class="shops">${M.nav.slice(4).map(v => `<button class="press" type="button" data-a="go" data-v="${v}"><span class="dot">${ic(v)}</span><b>${vname(v)}</b></button>`).join('')}<button class="press" type="button" data-a="settings"><span class="dot">${ic('gear')}</span><b>${vname('settings')}</b></button><button class="press" type="button" data-a="switcher"><span class="dot">${ic(M.icon)}</span><span><b>${M.label}</b><small>Switch business type</small></span></button><button class="press" type="button" data-a="account"><span class="dot">${ic('user')}</span><span><b>${esc(sess.name)}</b><small>${esc(roleOf().name)}. Switch or sign out</small></span></button></div><a class="btn" href="index.html">Back to website</a>`),
  palette:openPal, palgo:d => runPal(+d.n)
};
const saveRx = () => { if ($('#rxdoc')) { ui.rxDoc = $('#rxdoc').value; ui.rxPat = $('#rxpat').value; ui.rxAddr = $('#rxaddr')?.value ?? ui.rxAddr; ui.rxPad = $('#rxpad')?.value ?? ui.rxPad; ui.rxDup = $('#rxdup')?.checked ?? ui.rxDup; } const k = $('#khatawho'); if (k) S.cart.who = k.value === '' ? null : +k.value; };
function ret(id, no) { const m = med(id), b = m.batches.find(x => x.no === no), sup = b.sup || m.sup; S.returned.push({sup, val:b.units * m.cost / m.pack, d:iso(NOW), no, id, u:b.units, rno:S.nextPr++}); logMove(m, no, -b.units, 'Returned', 'To supplier', sup); m.batches = m.batches.filter(x => x !== b); }

/* ---------- Search anything ---------- */
const pal = $('#pal'); let palL = [];
function palList() {
  const q = ui.palQ.trim().toLowerCase(), hit = s => s.toLowerCase().includes(q);
  const go_ = [...M.nav, 'settings'].map(v => ({t:vname(v), s:'Go to', i:ic(v), f:() => go(v)})), acts = [{t:'Add a new medicine', s:'Action', i:ic('plus'), f:() => medForm()}, {t:'Scan a barcode', s:'Action', i:ic('scan'), f:() => scanSheet()}, {t:'New store transfer', s:'Action', i:ic('stores'), f:() => A.newtr({})}, {t:'Switch business type', s:'Action', i:ic('store'), f:A.switcher}, {t:'Switch user or sign out', s:'Action', i:ic('user'), f:A.account}].filter(x => can({'Add a new medicine':'edit', 'New store transfer':'move'}[x.t]));
  if (!q) return [...go_, ...acts];
  return [...S.meds.filter(m => hit(m.name + m.mol)).slice(0, 7).map(m => ({t:m.name, s:qty(m, avail(m)), i:glyph(m, 30), f:() => medSheet(m.id)})), ...(q.length > 2 && can('stock') ? S.meds.flatMap(m => m.batches.filter(b => b.units && b.no.toLowerCase().startsWith(q)).map(b => ({t:`Batch ${b.no}, ${m.name}`, s:`Expires ${fExp(b.exp)}`, i:glyph(m, 30), f:() => batchSheet(m.id, b.no)}))).slice(0, 4) : []), ...go_.filter(x => hit(x.t)), ...S.people.filter(p => M.nav.includes('khata') && hit(p.name)).map(p => ({t:p.name, s:`Owes ${inr(owed(p))}`, i:ic('user'), f:() => personSheet(p.id)})), ...(!can('sales') ? [] : [...S.past, ...S.bills]).filter(b => String(b.no).startsWith(q) || (q.length > 2 && hit(b.who))).slice(-5).map(b => ({t:`Bill ${b.no}, ${b.who}`, s:inr(b.total), i:ic('bill'), f:() => A.receipt({id:b.no})})), ...Object.values(REPORT_LIST).flatMap(Object.entries).filter(([n, to]) => hit(n) && M.nav.includes(to.split(':')[0])).slice(0, 5).map(([n]) => ({t:n, s:'Report', i:ic('reports'), f:() => A.openrep({v:n})})), ...acts.filter(x => hit(x.t))].slice(0, 14);
}
function drawPal() { palL = palList(); $('ul', pal).innerHTML = palL.map((x, i) => `<li role="option" id="po${i}" data-a="palgo" data-n="${i}" aria-selected="${i === ui.palI}">${x.i}<span>${esc(x.t)}</span><small>${esc(x.s)}</small></li>`).join('') || '<li><span class="muted">No match</span></li>'; $('input', pal).setAttribute('aria-activedescendant', 'po' + ui.palI); $(`#po${ui.palI}`)?.scrollIntoView({block:'nearest'}); }
function openPal() { if (pal.open) return; ui.palQ = ''; ui.palI = 0; pal.innerHTML = `<label class="field">${ic('search')}<span class="sr">Search</span><input id="palq" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="pall" placeholder="Search medicines, bills, reports"></label><ul id="pall" role="listbox"></ul>`; pal.showModal(); drawPal(); pal.offsetWidth; pal.classList.add('in'); $('#palq').focus(); }
function shutPal() { pal.classList.remove('in'); setTimeout(() => pal.close(), calm.matches ? 0 : 150); }
function runPal(i) { const x = palL[i]; if (!x) return; pal.classList.remove('in'); pal.close(); x.f(); }
pal.addEventListener('cancel', e => { e.preventDefault(); shutPal(); });

/* ---------- Shell ---------- */
function shell() {
  if (!sess) return; bell(); whoami();
  $('#shop').innerHTML = `${LOGO}<span><b>${esc(M.name)}</b><small>${M.label}</small></span><i class="chev">${ic('down', 16)}</i>`; $('#shop').setAttribute('aria-label', `${M.name}. Switch business type`);
  const n = {requests:S.reqs.filter(r => r.st === 1).length, expiry:expiring(30).length};
  const nav = $('#nav'), key = [S.mode, sess.role, S.set.lang, M.nav].join(), had = nav.dataset.m === key; if (!had) { nav.dataset.m = key; nav.innerHTML = `<div class="pill"></div>${M.nav.map(v => `<a href="#${S.mode}/${v}" data-nav="${v}" aria-label="${vname(v)}" title="${vname(v)}">${ic(v)}<span>${vname(v)}</span><em hidden></em></a>`).join('')}`; }
  $$('a', nav).forEach(a => { const v = a.dataset.nav; a.toggleAttribute('aria-current', v === view); if (v === view) a.setAttribute('aria-current', 'page'); const e = $('em', a); e.hidden = !n[v]; e.textContent = n[v] || ''; });
  const on = $('[aria-current]', nav); $('.pill', nav).hidden = !on; if (on) { const p = $('.pill', nav); if (!had) p.style.transition = 'none'; p.style.transform = `translateY(${on.offsetTop}px)`; if (!had) { p.offsetWidth; p.style.transition = ''; } }
  $('#tabs').innerHTML = M.nav.slice(0, 4).map(v => `<a href="#${S.mode}/${v}" ${v === view ? 'aria-current="page"' : ''}>${ic(v, 24)}<span>${vname(v)}</span></a>`).join('') + `<button type="button" data-a="more" ${M.nav.indexOf(view) > 3 || view === 'settings' ? 'aria-current="page"' : ''}>${ic('more', 24)}<span>${S.set.lang === 'hi' ? 'और' : 'More'}</span></button>`;
  const cell = M.nav.includes('bill') && S.mode !== 'wholesale'; $('#primary').hidden = view === 'bill' || view === 'requests' || !(cell || M.nav.includes('requests')); $('#primary').innerHTML = cell ? `${ic('plus', 18)}New bill` : `${ic('requests', 18)}Pack orders`;
}
function draw(quiet) {
  const el = $('#view'), y = el.scrollTop; el.classList.toggle('fixed', view === 'bill'); el.innerHTML = V[view](); prune(el); placeThumbs(el); if (view === 'bill') { lastTotal = sums().net; drawBill(); }
  if (quiet) el.scrollTop = y; else enter(); shell(); document.title = `${vname(view)} · PharmaHub demo`;
}
function enter() { if (calm.matches || document.hidden) return; const k = view === 'bill' ? $$('.pos>*') : $$('.wrap>*'); k.slice(0, 5).forEach((e, i) => e.animate([{opacity:0, transform:'translateY(10px)'}, {opacity:1, transform:'none'}], {duration:300, delay:i * 28, easing:'cubic-bezier(.22,1,.36,1)', fill:'backwards'})); }
/* Refresh one tab's content while its switch keeps sliding */
function retab(v) { const y = $('#view').scrollTop, olds = $$('#view .seg').map(s => $('.thumb', s).style.cssText); draw(true); $$('#view .seg').forEach((s, i) => { if (!olds[i]) return; const t = $('.thumb', s); t.style.cssText = olds[i] + ';transition:none'; t.offsetWidth; t.style.transition = ''; }); placeThumbs($('#view'), true); $('#view').scrollTop = y; $(`#view .seg [data-v="${v}"]`)?.focus({preventScroll:true}); }
/* Update the sales panel in place so its columns and total move instead of blinking */
function swap(sel, html) {
  const box = document.createElement('div'); box.innerHTML = html; const now = $(sel), nx = $(sel, box), big = $('.big', now), to = +$('.big', nx).dataset.glide; big._v ??= +big.dataset.glide; big.dataset.glide = to; glide(big, to);
  ['.delta', '.trio'].forEach(q => $(q, now).replaceWith($(q, nx))); const c = $('.chart', nx); $('.chart', now).replaceWith(c); if (!calm.matches) $$('.bars b', c).forEach((b, i) => b.animate([{transform:'scaleY(0)'}, {transform:'none'}], {duration:420, delay:i * 8, easing:'cubic-bezier(.22,1,.36,1)', fill:'backwards'}));
}
function setMode(m) { S = states[m] ??= seedState(m); syncM(); snap = null; $('#toast').classList.remove('in'); Object.assign(ui, {open:null, posQ:'', stockQ:'', stockF:'all', range:'today', rep:'sales', buy:'suggest', rxDoc:'', rxPat:'', rxAddr:'', rxPad:'', rxDup:false, pay:'UPI', stk:'meds', stv:'over', reg:m === 'wholesale' ? 'h' : 'rx', sal:'hist', kh:'acc', gt:'r1', tm:'people', span:'day', when:'today', hq:'', per:'30', logf:'All', set:'profile', cnt:null, stq:'', tr:null}); }
function go(v, force) { if (!M.nav.includes(v) && v !== 'settings') return toast('Your role does not open that screen.'); const h = `#${S.mode}/${v}`; if (location.hash === h) { if (force || view !== v) { view = v; draw(); } return; } scrolls[S.mode + view] = $('#view').scrollTop; try { history.pushState(null, '', h); } catch { location.hash = h; return; } view = v; draw(); $('#view').scrollTop = 0; }
function route() {
  const [m, v] = location.hash.slice(1).split('/'); if (!sess) return gate(MODES[m] ? m : null, v);
  if (!S || (MODES[m] && m !== S.mode)) { setMode(MODES[m] ? m : sess.mode); signedAs(sess.role); }
  view = M.nav.includes(v) || v === 'settings' ? v : M.nav[0]; draw(); $('#view').scrollTop = scrolls[S.mode + view] || 0;
}

document.addEventListener('click', e => {
  const nav = e.target.closest('#nav a,#tabs a'); if (nav && !e.metaKey && !e.ctrlKey) { e.preventDefault(); go(nav.getAttribute('href').split('/')[1]); return; }
  const el = e.target.closest('[data-a]'); if (el && !el.disabled) { if (!can(NEED[el.dataset.a])) return toast('Your role cannot do this. Ask the owner or a manager.'); A[el.dataset.a]?.(el.dataset, el); return; }
  if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) shut(); } if (e.target === pal) { const r = pal.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) shutPal(); }
});
document.addEventListener('input', e => { const t = e.target; if (t.id === 'posq') { ui.posQ = t.value; ui.cur = 0; $('#tiles').innerHTML = tiles(); $('#tiles').scrollTop = 0; } else if (t.id === 'stockq') { ui.stockQ = t.value; $('#stocklist').innerHTML = stockList(); } else if (t.id === 'palq') { ui.palQ = t.value; ui.palI = 0; drawPal(); } });
document.addEventListener('keydown', e => {
  const t = e.target, typing = /INPUT|SELECT|TEXTAREA/.test(t.tagName);
  if (!sess) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPal(); return; }
  if (pal.open) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ui.palI = (ui.palI + (e.key === 'ArrowDown' ? 1 : -1) + palL.length) % (palL.length || 1); drawPal(); } else if (e.key === 'Enter') { e.preventDefault(); runPal(ui.palI); } return; }
  if (e.key === 'Enter' && (t.id === 'posq' || t.id === 'scanq' || t.id === 'stockq') && isCode(t.value)) { e.preventDefault(); const c = t.value; t.value = ''; if (t.id === 'posq') ui.posQ = ''; if (t.id === 'stockq') ui.stockQ = ''; onScan(c); if (t.id === 'posq') $('#tiles').innerHTML = tiles(); return; }
  if (t.id === 'posq') { const l = posList().filter(m => avail(m)); if (e.key === 'Enter' && ui.posQ && l.length) { e.preventDefault(); const m = posList()[ui.posQ ? ui.cur : 0]; if (m && avail(m)) { add(m.id); t.select(); } } else if (ui.posQ && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); ui.cur = Math.max(0, Math.min(posList().length - 1, ui.cur + (e.key === 'ArrowDown' ? 1 : -1))); $('#tiles').innerHTML = tiles(); $('.tile.cur')?.scrollIntoView({block:'nearest'}); } }
  if (e.key === '/' && !typing && !dlg.open) { const f = $('#posq,#stockq'); if (f) { e.preventDefault(); f.focus(); } else { e.preventDefault(); openPal(); } }
  if (e.key === 'Enter' && t.matches('tr[data-a]')) t.click();
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && view === 'bill' && S.cart.lines.length && !dlg.open) { e.preventDefault(); paySheet(); }
});
const tip = $('#tip'), showTip = el => { tip.innerHTML = ''; const b = document.createElement('b'); b.textContent = el.dataset.tip; tip.append(b, el.dataset.sub); const r = el.getBoundingClientRect(), w = tip.offsetWidth, mark = $('b', el)?.getBoundingClientRect() || r; tip.style.transform = `translate(${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px,${Math.max(8, mark.top - tip.offsetHeight - 8)}px)`; tip.style.opacity = 1; };
document.addEventListener('pointerover', e => { const el = e.target.closest('[data-tip]'); if (el) showTip(el); else tip.style.opacity = 0; });
document.addEventListener('focusin', e => { if (e.target.dataset?.tip && e.target.matches(':focus-visible')) showTip(e.target); else tip.style.opacity = 0; });
addEventListener('popstate', () => { if (dlg.open) shut(); route(); });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { placeThumbs(); shell(); }, 80); });
$('#gear').innerHTML = ic('bell'); if (!/Mac|iPhone|iPad/.test(navigator.platform)) $('#kk').textContent = 'Ctrl K';
