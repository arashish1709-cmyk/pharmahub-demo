/* Plans, prices, the test checkout and tax invoices for the software itself. Shared by the website, the app and the seller screen. */
const PLANS = [
  {key:'Basic', month:999, seats:3, stores:1, for:'One small shop', has:['Billing and barcode scanning', 'Batches and expiry', 'Basic GST reports']},
  {key:'Standard', month:2499, seats:5, stores:2, for:'A busy medical store', has:['Everything in Basic', 'Purchases and supplier invoices', 'Prescription, H and H1 registers', 'Khata and loyalty points', 'GST, e-way bill and audit reports']},
  {key:'Premium', month:4999, seats:15, stores:5, for:'Chains and hospitals', has:['Everything in Standard', 'Transfers and stock take', 'E-invoices and e-way bills', 'Your own staff roles', 'Priority support']},
  {key:'Enterprise', month:9999, seats:Infinity, stores:Infinity, for:'Stockists and large hospitals', has:['Everything in Premium', 'Wholesale orders and dispatch', 'Full compliance registers', 'Help with setting up']}
];
const SEAT = 249, TRIAL = 14, AUTOMAX = 15000, planOf = k => PLANS.find(p => p.key === k);
/* A year costs ten months, which saves 17%. GST on software is 18%, added on top. */
function quote(tier, year, seats = 0, credit = 0) { const p = planOf(tier), n = year ? 10 : 1, base = p.month * n, extra = seats * SEAT * n, net = Math.max(0, base + extra - credit), gst = Math.round(net * 18) / 100; return {base, extra, credit, net, gst, total:Math.round((net + gst) * 100) / 100}; }
/* Bank rules let a card or UPI renew by itself, without a code, up to ₹15,000 a time */
const autoOk = q => q.total <= AUTOMAX;
const PAYBY = [['upi', 'UPI', 'Google Pay, PhonePe, Paytm or any UPI app'], ['card', 'Card', 'Credit or debit card'], ['net', 'Net banking', 'All major banks'], ['bank', 'Bank transfer', 'NEFT or RTGS against an invoice']];
const payName = k => PAYBY.find(x => x[0] === k)[1];
const lim = n => n === Infinity ? 'Unlimited' : n;

/* A real, scannable QR code (version 5, low error correction, up to 106 letters) */
function qr(text) {
  const N = 37, bytes = [...new TextEncoder().encode(text)].slice(0, 106), bits = [], put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push(v >> i & 1); };
  put(4, 4); put(bytes.length, 8); bytes.forEach(b => put(b, 8)); put(0, Math.min(4, 864 - bits.length)); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let p = 0xEC; data.length < 108; p ^= 0xFD) data.push(p);
  const mul = (a, b) => { let z = 0; for (let i = 7; i >= 0; i--) { z = z << 1 ^ (z >> 7) * 0x11D; z ^= (b >> i & 1) * a; } return z; };
  let gen = Array(25).fill(0).concat(1), root = 1; for (let i = 0; i < 26; i++) { for (let j = 0; j < 26; j++) { gen[j] = mul(gen[j], root); if (j + 1 < 26) gen[j] ^= gen[j + 1]; } root = mul(root, 2); }
  const rem = Array(26).fill(0); data.forEach(b => { const f = b ^ rem.shift(); rem.push(0); gen.forEach((g, i) => rem[i] ^= mul(g, f)); });
  const all = data.concat(rem), m = Array.from({length:N}, () => Array(N).fill(0)), fn = Array.from({length:N}, () => Array(N).fill(false)), set = (x, y, v) => { if (x >= 0 && y >= 0 && x < N && y < N) { m[y][x] = v ? 1 : 0; fn[y][x] = true; } };
  for (let i = 0; i < N; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  [[3, 3], [N - 4, 3], [3, N - 4]].forEach(([cx, cy]) => { for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); } });
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(30 + x, 30 + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  const F = 0b111011111000100, b = i => F >> i & 1; for (let i = 0; i < 6; i++) set(8, i, b(i)); set(8, 7, b(6)); set(8, 8, b(7)); set(7, 8, b(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, b(i)); for (let i = 0; i < 8; i++) set(N - 1 - i, 8, b(i)); for (let i = 8; i < 15; i++) set(8, N - 15 + i, b(i)); set(8, N - 8, 1);
  let i = 0; for (let r = N - 1; r >= 1; r -= 2) { if (r === 6) r = 5; for (let v = 0; v < N; v++) for (let j = 0; j < 2; j++) { const x = r - j, y = (r + 1 & 2) === 0 ? N - 1 - v : v; if (!fn[y][x]) { const bit = i < all.length * 8 ? all[i >> 3] >> 7 - (i & 7) & 1 : 0; i++; m[y][x] = bit ^ ((x + y) % 2 === 0 ? 1 : 0); } } }
  return `<svg class="qr" viewBox="-3 -3 43 43" role="img" aria-label="Test payment QR code"><rect x="-3" y="-3" width="43" height="43" rx="3" fill="#fff"/><path fill="#10201b" d="${m.map((row, y) => row.map((v, x) => v ? `M${x} ${y}h1v1h-1z` : '').join('')).join('')}"/></svg>`;
}

/* ---------- Pieces of the checkout ---------- */
const lineHTML = (l, v, b) => `<div class="${b ? 'b' : ''}"><span>${l}</span><span class="num">${v}</span></div>`;
const quoteHTML = (tier, year, seats, q) => `<div class="quote">${lineHTML(`${tier}, ${year ? 'one year' : 'one month'}`, inr2(q.base))}${seats ? lineHTML(`${plural(seats, 'extra seat')}`, inr2(q.extra)) : ''}${q.credit ? lineHTML('Less unused days of your old plan', '− ' + inr2(Math.min(q.credit, q.base + q.extra))) : ''}${lineHTML('GST 18%', inr2(q.gst))}${lineHTML('To pay now', inr2(q.total), 1)}</div>`;
const testNote = '<div class="note">Test payment. No money moves, and no card or bank details are asked for.</div>';
function payStep(how, q, ref) {
  return how === 'upi' ? `<div class="center">${qr(`PharmaHub demo. Test payment of Rs ${q.total} for ${ref}. No money moves.`)}<p class="paytotal sm">${inr2(q.total)}</p><p class="muted">Scan with any UPI app${autoOk(q) ? ' and approve automatic renewal once' : ''}.</p></div>`
    : how === 'bank' ? `<div class="center"><p class="paytotal sm">${inr2(q.total)}</p><p class="muted">Your account number for this invoice shows here. The payment is matched to ${ref} by itself, usually the same day.</p></div>`
    : `<div class="center"><p class="paytotal sm">${inr2(q.total)}</p><p class="muted">${how === 'card' ? 'Razorpay’s secure card page opens here, followed by the bank’s one-time code.' : 'The bank’s own sign-in page opens here.'}</p></div>`;
}
const SELLER = {name:'GreenMinds Industries', line:'Sample tax invoice, not a real bill'};
function planInvoice(v, buyer) { return `<div class="receipt paper"><h3>${SELLER.name}</h3><p>${SELLER.line}</p><p>No. ${esc(v.no)}, ${fDate(v.d, {day:'numeric', month:'short', year:'numeric'})}</p><p>To ${esc(buyer)}</p><table><thead><tr><th>PharmaHub plan</th><th class="n">Amount</th></tr></thead><tbody><tr><td>${v.tier}, ${v.year ? 'one year' : 'one month'}</td><td class="n">${nf2.format(v.q.base)}</td></tr>${v.q.extra ? `<tr><td>Extra seats</td><td class="n">${nf2.format(v.q.extra)}</td></tr>` : ''}${v.q.credit ? `<tr><td>Unused days of the old plan</td><td class="n">${nf2.format(-Math.min(v.q.credit, v.q.base + v.q.extra))}</td></tr>` : ''}</tbody></table><div class="t"><span>Taxable value</span><span>${nf2.format(v.q.net)}</span></div><div class="t"><span>GST 18%</span><span>${nf2.format(v.q.gst)}</span></div><div class="t b"><span>Total${v.st === 'Paid' ? `, paid by ${payName(v.how)}` : ''}</span><span>${inr2(v.q.total)}</span></div></div>`; }
