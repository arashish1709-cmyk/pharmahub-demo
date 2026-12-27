/* Sample data. Every shop, person, price and quantity here is invented for the demo. */
const NOW = (() => { const d = new Date(); d.setHours(17, 40, 0, 0); return d; })();
const DAY = 864e5;
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const fromIso = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const daysTo = s => Math.round((fromIso(s) - fromIso(iso(NOW))) / DAY);
const fDate = (s, o = {day:'numeric', month:'short'}) => (typeof s === 'string' ? fromIso(s) : s).toLocaleDateString('en-IN', o);
const fExp = s => fDate(s, {month:'short', year:'2-digit'});
const monthEnd = off => iso(new Date(NOW.getFullYear(), NOW.getMonth() + off + 1, 0));
const ago = n => iso(new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - n));
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* name, molecule, form, pack, schedule, category, rack, MRP, cost share, reorder level, sold in 30 days, colours, batches [months to expiry, packs] */
const CATALOGUE = [
 ['Paracetamol 500 mg','Paracetamol','tab',15,'OTC','Pain & fever','A1',18,.70,40,212,'#f4f4ef','#f4f4ef',[[7,60],[15,118]]],
 ['Paracetamol 650 mg','Paracetamol','tab',15,'OTC','Pain & fever','A1',32,.70,40,188,'#fbf8f0','#fbf8f0',[[2,14],[13,96]]],
 ['Ibuprofen 400 mg','Ibuprofen','tab',10,'H','Pain & fever','A2',14,.68,20,54,'#e58aa0','#e58aa0',[[9,42]]],
 ['Aceclofenac 100 mg','Aceclofenac','tab',10,'H','Pain & fever','A2',46,.66,20,61,'#f2d489','#f2d489',[[1,9],[11,38]]],
 ['Diclofenac gel 30 g','Diclofenac','tube',1,'OTC','Pain & fever','A4',92,.70,10,24,'#4d8fd1','#f6f6f6',[[10,22]]],
 ['Amoxicillin 500 mg','Amoxicillin','cap',10,'H1','Antibiotic','B1',88,.67,25,74,'#c7453b','#f0b83f',[[4,18],[12,41]]],
 ['Amoxicillin + clavulanic acid 625 mg','Amoxicillin + clavulanic acid','tab',10,'H1','Antibiotic','B1',182,.66,20,66,'#fafaf4','#fafaf4',[[2,11],[8,26]]],
 ['Azithromycin 500 mg','Azithromycin','tab',3,'H1','Antibiotic','B2',71,.66,24,82,'#efb9c4','#efb9c4',[[6,13]]],
 ['Cefixime 200 mg','Cefixime','tab',10,'H1','Antibiotic','B2',108,.67,18,47,'#f3e2b0','#f3e2b0',[[0,7],[10,31]]],
 ['Ciprofloxacin 500 mg','Ciprofloxacin','tab',10,'H1','Antibiotic','B3',44,.65,18,29,'#fdfdfd','#fdfdfd',[[14,36]]],
 ['Amlodipine 5 mg','Amlodipine','tab',15,'H','Heart & BP','C1',42,.68,30,121,'#ffffff','#ffffff',[[5,20],[16,74]]],
 ['Telmisartan 40 mg','Telmisartan','tab',15,'H','Heart & BP','C1',98,.67,30,134,'#f6f3e8','#f6f3e8',[[3,12],[14,63]]],
 ['Atorvastatin 10 mg','Atorvastatin','tab',15,'H','Heart & BP','C2',84,.66,25,98,'#fbfbfb','#fbfbfb',[[12,16]]],
 ['Aspirin 75 mg','Aspirin','tab',14,'OTC','Heart & BP','C2',6,.70,30,90,'#f2a65a','#f2a65a',[[9,88]]],
 ['Metformin 500 mg','Metformin','tab',20,'H','Diabetes','D1',34,.69,40,166,'#ffffff','#ffffff',[[6,31],[18,102]]],
 ['Glimepiride 1 mg','Glimepiride','tab',15,'H','Diabetes','D1',62,.67,20,57,'#e79bb4','#e79bb4',[[8,39]]],
 ['Insulin glargine 100 IU/ml','Insulin glargine','inj',1,'H','Diabetes','Fridge 1',640,.80,6,14,'#e9f3f0','#7a4fa3',[[1,2],[7,9]]],
 ['Pantoprazole 40 mg','Pantoprazole','tab',15,'H','Stomach','E1',128,.63,30,143,'#f0c64b','#f0c64b',[[5,22],[13,70]]],
 ['Omeprazole 20 mg','Omeprazole','cap',15,'H','Stomach','E1',58,.64,20,49,'#7b4bb0','#f0a7bf',[[10,44]]],
 ['Ondansetron 4 mg','Ondansetron','tab',10,'H','Stomach','E2',52,.66,15,33,'#f8d9a6','#f8d9a6',[[2,17],[11,14]]],
 ['ORS sachet 21 g','Oral rehydration salts','pkt',1,'OTC','Stomach','E3',22,.72,60,176,'#f08a3c','#fff3e0',[[4,48]]],
 ['Antacid suspension 170 ml','Aluminium + magnesium hydroxide','syr',1,'OTC','Stomach','E3',118,.72,12,31,'#f7a8bd','#ffffff',[[0,4],[9,19]]],
 ['Cetirizine 10 mg','Cetirizine','tab',10,'OTC','Allergy & cold','F1',19,.62,30,117,'#ffffff','#ffffff',[[15,96]]],
 ['Levocetirizine + montelukast','Levocetirizine + montelukast','tab',10,'H','Allergy & cold','F1',138,.64,20,72,'#d6e39b','#d6e39b',[[3,8],[12,29]]],
 ['Cough syrup 100 ml','Dextromethorphan','syr',1,'H','Allergy & cold','F2',104,.70,18,63,'#7c2d3a','#e6ded1',[[-1,3],[6,11]]],
 ['Salbutamol inhaler','Salbutamol','syr',1,'H','Allergy & cold','F3',146,.74,8,19,'#6fb3dc','#3a77b0',[[11,14]]],
 ['Vitamin D3 60,000 IU','Cholecalciferol','cap',4,'OTC','Vitamins','G1',116,.60,15,52,'#f0a236','#f0a236',[[8,35]]],
 ['B-complex','B-complex vitamins','cap',10,'OTC','Vitamins','G1',38,.60,20,68,'#8e2f2f','#5b1f1f',[[1,12],[10,47]]],
 ['Iron + folic acid','Ferrous sulphate + folic acid','tab',15,'OTC','Vitamins','G2',46,.62,15,41,'#a8323a','#a8323a',[[7,33]]],
 ['Povidone iodine 20 g','Povidone iodine','tube',1,'OTC','First aid','H1',68,.70,10,22,'#8a4b22','#ffffff',[[13,18]]],
 ['Ceftriaxone 1 g injection','Ceftriaxone','inj',1,'H1','Antibiotic','B4',64,.62,15,38,'#f4f0dd','#c23b32',[[5,24],[9,30]]],
 ['Normal saline 500 ml','Sodium chloride 0.9%','syr',1,'H','First aid','H3',48,.66,20,44,'#cfe3ea','#6fa6b8',[[3,16],[16,40]]],
];
const MODES = {
  store:{key:'store', label:'Medical store', name:'Sanjeevani Medicos', place:'Main counter', user:'Neha', icon:'store', price:1, bills:46, qty:[5,20], reqLabel:null,
    nav:['today','bill','stock','expiry','buy','khata','reports'], party:'Customer', walk:'Walk-in customer'},
  hospital:{key:'hospital', label:'Hospital pharmacy', name:'Aarogya Hospital', place:'Central pharmacy', user:'Imran', icon:'hospital', price:1, bills:88, qty:[5,30], reqLabel:'Ward indents',
    nav:['today','requests','bill','stock','expiry','buy','reports'], party:'Patient', walk:'OPD patient'},
  wholesale:{key:'wholesale', label:'Wholesaler', name:'Mehta Pharma Distributors', place:'Warehouse 1', user:'Rajesh', icon:'wholesale', price:.78, bills:24, qty:[150,900], reqLabel:'Orders',
    nav:['today','requests','stock','expiry','buy','khata','reports'], party:'Retailer', walk:'Cash retailer'}
};
const SUPPLIERS = ['Apex Pharma Supply Co','MedLine Wholesale Distributors','Northfield Remedies'];
const PEOPLE = {
  store:[['Sunita Rao',2,1,0],['Harpreet Gill',1,0,1],['Mohan Iyer',1,2,0],['Farah Khan',1,0,0],['City Dental Clinic',5,3,2],['Deepak Joshi',0,1,1],['Lata Kulkarni',2,0,0]],
  hospital:[['Meera Nair',1,0,0]],
  wholesale:[['Sanjeevani Medicos',9,4,0],['Green Cross Chemist',6,3,5],['New Life Pharmacy',12,0,0],['Shree Ganesh Medical',4,6,2],['Aarogya Hospital',22,9,0],['Wellcare Drug House',3,0,4]]
};
const REPORT_LIST = {
  'Sales':['Business overview*','Sales analytics*','Daily, monthly and annual revenue*','Product-wise sales*','Category-wise sales*','Profit and margin analysis','Day-end reconciliation','User activity'],
  'Stock':['Inventory valuation*','Stock movement','Batch and expiry*','Low stock*','Dead and slow-moving stock','Schedule H1 register*'],
  'Purchases and credit':['Purchase analytics','Customer credit and receivables*','Supplier payables','Financial audit trail'],
  'GST and compliance':['Tax dashboard*','GST transaction summary*','GST rate and tax mapping','GST sales register','GST purchase register','GSTR-1 preparation*','GSTR-3B summary*','HSN-wise sales summary*','Tax liability and ITC*','E-invoice status','E-invoice details and cancellation','E-way bill status','E-way bill details','Filing period reconciliation','Compliance exceptions']
};
function seedState(mode) {
  const M = MODES[mode], r = rng({store:11, hospital:23, wholesale:37}[mode]), pick = a => a[Math.floor(r() * a.length)];
  const meds = CATALOGUE.map((c, i) => ({id:i, name:c[0], mol:c[1], form:c[2], pack:c[3], sch:c[4], cat:c[5], rack:c[6], price:Math.round(c[7]*M.price*100)/100, mrp:c[7], cost:c[7]*M.price*c[8], min:c[9], sold:c[10], c1:c[11], c2:c[12],
    hsn:'3004', sup:SUPPLIERS[i % 3], batches:c[13].map(([m, q], j) => ({no:String.fromCharCode(65 + i % 24) + (2210 + i*37 + j*411), exp:monthEnd(m), units:q*c[3]}))}));
  const people = PEOPLE[mode].map((p, i) => ({id:i, name:p[0], phone:'98' + (55500100 + i*7), age:[1,2,3].map(j => p[j] * (mode === 'wholesale' ? 14200 : 460) + (p[j] ? Math.round(r()*300) : 0)), log:[]}));
  people.forEach(p => p.age.forEach((a, j) => a && p.log.push({d:ago([9, 41, 74][j] + p.id), t:'Credit bill', amt:a})));
  const pays = mode === 'wholesale' ? ['Khata','Khata','UPI','Cash'] : mode === 'hospital' ? ['UPI','Card','Card','Cash'] : ['UPI','UPI','UPI','Cash','Cash','Card','Khata'];
  const names = ['Anil Verma','Pooja Shah','Ramesh Pillai','Kavita Desai','Sameer Ali','Geeta Menon','Vikas Yadav'], docs = ['Dr. S. Banerjee','Dr. A. Fernandes','Dr. R. Chawla'];
  const bills = [];
  for (let i = 0; i < M.bills; i++) {
    const t = Math.round(545 + (i + r()*.8) / M.bills * 512), n = 1 + Math.floor(r()*3.2), items = [], seen = new Set();
    for (let j = 0; j < n; j++) { const m = pick(meds); if (seen.has(m.id)) continue; seen.add(m.id); const big = m.pack === 1;
      items.push([m.id, big ? Math.max(1, Math.round((1 + r()*1.6) * (mode === 'wholesale' ? 24 : 1))) : mode === 'store' ? pick([m.pack, m.pack, m.pack*2, Math.min(6, m.pack)]) : Math.round((M.qty[0] + r()*(M.qty[1]-M.qty[0])) / m.pack + 1) * m.pack]); }
    const total = Math.round(items.reduce((a, [id, u]) => a + u * meds[id].price / meds[id].pack, 0)), rx = items.some(([id]) => /^H/.test(meds[id].sch)), pay = pick(pays);
    const who = pay === 'Khata' ? pick(people).name : mode === 'wholesale' ? pick(people).name : r() < .45 ? pick(names) : M.walk;
    bills.push({no:1201 + i, t, who, items, total, pay, rx:rx ? {doc:pick(docs), pat:who === M.walk ? pick(names) : who} : null});
  }
  const todayTotal = bills.reduce((a, b) => a + b.total, 0), wk = [.62, 1.06, 1, .98, 1.02, 1.08, 1.2], days = [];
  for (let i = 75; i >= 1; i--) { const d = new Date(NOW - i*DAY), f = wk[d.getDay()] * (.9 + r()*.22) * (1.32 - i*.0016); days.push({d:iso(d), total:Math.round(todayTotal*f), bills:Math.round(M.bills*1.3*f)}); }
  /* Size stock and sales per medicine so they add up to the shop's own 30-day total */
  const month = days.slice(-29).reduce((a, d) => a + d.total, 0) + todayTotal, k = month / meds.reduce((a, m) => a + m.sold * m.price, 0);
  meds.forEach((m, i) => { m.sold = Math.max(1, Math.round(m.sold * k)); m.min = Math.ceil(m.min * k); m.batches.forEach((b, j) => { b.units = Math.max(1, Math.round(b.units / m.pack * k)) * m.pack; if (!j && m.pack > 1 && mode !== 'wholesale') b.units -= i * 3 % m.pack; }); });
  const S = {mode, meds, people, bills, days, nextBill:1201 + M.bills, nextPo:318, cart:{lines:[], who:null, disc:0}, done:[], returned:[]};
  S.pos = [{no:317, sup:SUPPLIERS[0], d:ago(2), st:'Arriving today', lines:[[7,30],[15,40]]},{no:316, sup:SUPPLIERS[1], d:ago(1), st:'Sent', lines:[[24,24],[22,60]]},{no:315, sup:SUPPLIERS[2], d:ago(6), st:'Received', lines:[[14,60],[17,40]]}].map(p => ({...p, lines:p.lines.map(([id, q]) => [id, Math.max(5, Math.round(q*k/5)*5)])}));
  const q = mode === 'hospital' ? 1 : 8;
  S.reqs = mode === 'store' ? [] : (mode === 'hospital'
    ? [['ICU','Sister Leela',1,'Urgent',[[30,12],[31,10],[19,2]]],['Ward 3, Medical','Sister Anu',1,'',[[17,4],[10,3],[14,3]]],['Emergency','Dr. Rohit',1,'Urgent',[[31,6],[1,5],[7,4]]],['Maternity','Sister Joy',2,'',[[28,6],[0,4]]],['Operation theatre 2','Sister Ruth',2,'',[[30,8],[29,5]]],['Ward 5, Paediatrics','Sister Asha',3,'',[[20,20],[21,3]]]]
    : [['Green Cross Chemist','Route 2',1,'Urgent',[[0,20],[17,10],[7,15]]],['New Life Pharmacy','Route 1',1,'',[[11,12],[14,14]]],['Shree Ganesh Medical','Route 4',1,'',[[22,18],[23,6]]],['Sanjeevani Medicos','Route 1',2,'',[[5,10],[6,6],[26,8]]],['Wellcare Drug House','Route 3',3,'',[[20,60],[1,16]]]]
  ).map((x, i) => ({id:i, no:(mode === 'hospital' ? 'IND-' : 'ORD-') + (741 + i), who:x[0], by:x[1], st:x[2], tag:x[3], at:`${3 + (i*2)%4}:${i%2 ? '05' : '40'} pm`, lines:x[4].map(([id, n]) => ({id, packs:n*q, ok:x[2] > 2}))}));
  return S;
}
