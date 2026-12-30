/* Sign in, roles and permissions. The logins here are made up for the demo and open nothing else. */
const CAPS = {
  'Screens':{dash:'Today screen', pick:'Pick and pack orders', stock:'See medicines', batches:'See batches, expiry and movements', buy:'See purchases', sales:'See sales history', cust:'Customers and their payments', stores:'See stores', reports:'Reports, GST and registers', people:'See staff', audit:'See the activity log'},
  'Selling':{sell:'Make bills and run the cash register', void:'Cancel bills', refund:'Returns and refunds', credit:'Change credit limits', rx:'Prescription register'},
  'Stock and purchases':{edit:'Add and edit medicines', del:'Stop selling a medicine', import:'Import a medicine list', adjust:'Adjust and count stock', move:'Transfer stock between stores', order:'Create orders and suppliers', grn:'Receive deliveries', approve:'Approve invoices and pay suppliers'},
  'Office':{export:'Download CSV files', file:'File GST returns', staff:'Add and change staff', shops:'Add and change stores', biz:'Change shop settings', roles:'Change what roles can do', plan:'Subscription'}
};
const ALLCAPS = Object.values(CAPS).flatMap(Object.keys);
/* The same access each role has in the current app */
const ROLES = [
  {key:'owner', name:'Owner', does:'Everything, including staff, roles and subscription', can:ALLCAPS},
  {key:'manager', name:'Store manager', does:'Daily work, purchases, reports and GST', can:ALLCAPS.filter(c => !['del', 'import', 'rx', 'file', 'staff', 'shops', 'roles', 'plan'].includes(c))},
  {key:'cashier', name:'Cashier', does:'Billing, sales history and customers', can:['pick', 'stock', 'sales', 'cust', 'sell']},
  {key:'staff', name:'Staff', does:'Looks up stock and picks orders', can:['dash', 'pick', 'stock', 'batches', 'buy']}
];
const VIEWCAP = {today:'dash', requests:'pick', bill:'sell', sales:'sales', stock:'stock', expiry:'batches', buy:'buy', stores:'stores', khata:'cust', gst:'reports', registers:'reports', reports:'reports', team:'people'};
const NEED = {};
Object.entries({
  sell:'add addbill pay paymode given complete clearbill billmed custpick custset offer cashcount expense saveexp closeshift doclose rxbill', void:'voidbill dovoid reopen', refund:'retbill doret', credit:'limit', rx:'newrx saverx', edit:'newmed editmed savemed newcat savecat', del:'delmed', import:'import doimport',
  adjust:'addbatch savebatch newadj saveadj startcount savecount applycount dropcount return returnall', move:'newtr traddl trrm sendreq topup declinetr steptr tr totr', order:'order ordermed pickfor sendord ordsup newpo addpol rmpol sendpo cancelpo newsup savesup', grn:'receive grn', approve:'okinv paysup inv toinv',
  cust:'settle remind stmt newcust savecust person', export:'csv', reports:'openrep togst einv einvall einvx doeinvx eway saveway', file:'filed json', staff:'newuser saveuser useroff', shops:'newstore savestore', roles:'newrole saverole cap', plan:'plan setplan', biz:'saveset numset hsn savehsn', sales:'receipt', batches:'batch', buy:'po sup'
}).forEach(([c, l]) => l.split(' ').forEach(a => NEED[a] = c));
const HINDI = {today:'आज', requests:'ऑर्डर', bill:'बिलिंग', sales:'बिक्री', stock:'स्टॉक', expiry:'एक्सपायरी', buy:'खरीद', stores:'दुकानें', khata:'ग्राहक खाता', gst:'जीएसटी', registers:'रजिस्टर', reports:'रिपोर्ट', team:'स्टाफ', settings:'सेटिंग'};

/* ---------- Who is signed in ---------- */
let sess = null; try { sess = JSON.parse(sessionStorage.getItem('ph-in')); if (sess && !MODES[sess.mode]) sess = null; } catch {}
const roleOf = () => S?.roles.find(r => r.key === sess.role) || ROLES.find(r => r.key === sess.role) || ROLES[3];
const can = k => !k || (!!sess && roleOf().can.includes(k));
const PASS = 'demo123', TEAM = {
  store:[['owner', 'Neha Kapoor'], ['manager', 'Arjun Sethi'], ['cashier', 'Divya Thomas'], ['staff', 'Karan Bose']],
  hospital:[['owner', 'Imran Qureshi'], ['manager', 'Ritu Malhotra'], ['cashier', 'Joseph Mathew'], ['staff', 'Seema Rawat']],
  wholesale:[['owner', 'Rohan Mehta'], ['manager', 'Sonal Jain'], ['cashier', 'Vinod Naik'], ['staff', 'Tara Singh']]
};
const loginId = (mode, role) => `${mode === 'wholesale' ? 'stockist' : mode === 'hospital' ? 'hospital' : 'pharmacy'}.${role}`;
function syncM() {
  const all = MODES[S.mode].nav, nav = all.filter(v => can(VIEWCAP[v])); if (!can('dash') && nav.includes('bill')) nav.sort((a, b) => (b === 'bill') - (a === 'bill'));
  M = {...MODES[S.mode], name:S.set.shop.name, nav};
}
/* Signing in clears the last person's screen, so nothing they opened carries over */
function signedAs(role, id) {
  const u = S.users.find(x => id != null ? x.id === id : x.role === role && x.st === 'Active') || S.users[0]; sess = {mode:S.mode, role:u.role, uid:u.id, name:u.name}; u.last = 'Now';
  try { sessionStorage.setItem('ph-in', JSON.stringify(sess)); } catch {} snap = null; S.cart = newCart(); syncM(); if (!can('order')) ui.buy = 'orders'; if (!can('rx') && ui.reg === 'rx') ui.reg = 'h';
}
function enterAs(mode, role, id) { const first = !sess; if (first) sess = {mode, role, name:''}; const lang = gateLang; setMode(mode); S.set.lang = lang; signedAs(role, id); $('#gate').hidden = true; document.body.classList.remove('locked'); audit('Signed in'); const v = gateView; gateView = null; const h = v && M.nav.includes(v) ? v : M.nav[0]; view = ''; go(h, true); }
function signOut() { audit('Signed out'); const m = S.mode; sess = null; try { sessionStorage.removeItem('ph-in'); } catch {} shut(); gate(m); }

/* ---------- Sign-in page ---------- */
let gateMode = 'store', gateView = null, gateLang = 'en';
function gate(mode, v) { if (mode) gateMode = mode; gateView = v || null; document.body.classList.add('locked'); $('#gate').hidden = false; $('#toast').classList.remove('in'); document.title = 'Sign in · PharmaHub demo'; drawGate(); }
function drawGate(keepVals) {
  const g = $('#gate'), old = keepVals ? [$('#lid').value, $('#lpw').value] : ['', ''], hi = gateLang === 'hi', T = (en, h) => hi ? h : en, team = states[gateMode]?.users.filter(u => u.st === 'Active') || TEAM[gateMode].map(([role, name], id) => ({role, name, id}));
  g.lang = hi ? 'hi' : 'en';
  g.innerHTML = `<header><a class="brand" href="index.html">${LOGO}<span><b>PharmaHub</b><small>GreenMinds Industries</small></span></a>${seg('glang', [['en', 'English'], ['hi', 'हिन्दी']], gateLang)}</header>
  <div class="gatebox"><section class="card signin"><h1>${T('Sign in', 'साइन इन')}</h1><form id="lform" novalidate><label class="f">${T('User ID', 'यूज़र आईडी')}<input id="lid" autocomplete="off" autocapitalize="none" spellcheck="false" value="${esc(old[0])}"></label>
    <label class="f">${T('Password', 'पासवर्ड')}<span class="pw"><input id="lpw" type="password" autocomplete="off" value="${esc(old[1])}"><button type="button" class="link" data-a="showpw">${T('Show', 'दिखाएँ')}</button></span></label><p class="err" id="lerr" role="alert"></p><button class="btn pri big" type="submit">${T('Sign in', 'साइन इन करें')}</button></form>
    <div class="gatelinks"><button class="link" type="button" data-a="forgot">${T('Forgot password?', 'पासवर्ड भूल गए?')}</button><button class="link" type="button" data-a="signup">${T('Register a new business', 'नई दुकान जोड़ें')}</button></div></section>
  <section class="try"><h2>${T('Test logins', 'टेस्ट लॉगिन')}</h2><p class="muted">${T(`Tap a person to sign in. To type it yourself, the password is <b>${PASS}</b>.`, `किसी नाम पर टैप करें। खुद टाइप करना हो तो पासवर्ड <b>${PASS}</b> है।`)}</p><div class="chips">${seg('gmode', [['store', T('Pharmacy', 'मेडिकल स्टोर')], ['hospital', T('Hospital', 'अस्पताल')], ['wholesale', T('Stockist', 'स्टॉकिस्ट')]], gateMode)}</div>
    <div class="people">${team.map(u => { const r = states[gateMode]?.roles.find(x => x.key === u.role) || ROLES.find(x => x.key === u.role); return `<button class="press" type="button" data-a="signin" data-v="${u.role}" data-id="${u.id}"><span class="face">${initials(u.name)}</span><span class="g"><b>${esc(r.name)}</b><small>${esc(u.name)}. ${esc(r.does || '')}</small><small class="uid">${esc(u.uname || loginId(gateMode, u.role))}</small></span>${ic('right', 18)}</button>`; }).join('')}</div></section></div>
  <p class="muted foot">${T('A demo with sample data. Nothing is saved, and these logins work only here.', 'यह डेमो है। डेटा नमूना है और कुछ भी सेव नहीं होता।')}</p>`;
  placeThumbs(g);
}
const initials = n => esc(n.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase());
function tryLogin() {
  const id = $('#lid').value.trim().toLowerCase(), pw = $('#lpw').value, er = $('#lerr'), hi = gateLang === 'hi'; if (!id || !pw) { er.textContent = hi ? 'यूज़र आईडी और पासवर्ड भरें।' : 'Enter your user ID and password.'; $(id ? '#lpw' : '#lid').focus(); return; }
  if (id === 'greenminds.admin' && pw === PASS) { try { sessionStorage.setItem('ph-seller', '1'); } catch {} location.href = 'admin.html'; return; }
  for (const m of Object.keys(MODES)) { const l = states[m]?.users || TEAM[m].map(([role], i) => ({id:i, role, uname:loginId(m, role), st:'Active', pw:PASS})), u = l.find(x => x.uname === id); if (!u) continue; if ((u.pw || PASS) !== pw) break; if (u.st !== 'Active') { er.textContent = 'This login is switched off. Ask the owner.'; return; } return enterAs(m, u.role, u.id); }
  er.textContent = hi ? 'आईडी या पासवर्ड सही नहीं है।' : 'That user ID or password is not right.'; $('#lpw').select();
}
document.addEventListener('submit', e => { if (e.target.id === 'lform') { e.preventDefault(); tryLogin(); } });

/* ---------- Keep each role to its own buttons ---------- */
function prune(el) {
  $$('[data-need]', el).forEach(x => can(x.dataset.need) || x.remove());
  $$('[data-a]', el).forEach(x => {
    const a = x.dataset.a; if (a === 'receive' && !can('grn')) { x.dataset.a = 'po'; const l = $('.link', x); if (l) l.textContent = 'See'; return; }
    if (a === 'go' ? x.dataset.v === 'settings' || M.nav.includes(x.dataset.v) : can(NEED[a])) return;
    if (x.matches('tr,.rows>button')) { x.removeAttribute('data-a'); x.removeAttribute('tabindex'); if (x.matches('button')) x.disabled = true; } else x.remove();
  });
  $$('.sf,.acts', el).forEach(x => x.children.length || x.remove());
}
function whoami() { $('#setbtn').innerHTML = `${ic('gear')}<span><b>${vname('settings')}</b></span>`; $('#setbtn').classList.toggle('on', view === 'settings'); $('#me').innerHTML = `<span class="face">${initials(sess.name)}</span><span><b>${esc(sess.name)}</b><small>${esc(roleOf().name)}</small></span>`; $('#me').setAttribute('aria-label', `${sess.name}, ${roleOf().name}. Switch user or sign out`); }
const audit = act => S?.audit.push({d:iso(NOW), t:1060, who:sess?.name || '', act});
Object.assign(A, {
  account:() => sheet(esc(sess.name), esc(roleOf().name), `<p class="muted">${esc(roleOf().does || '')}</p><div><h3>Try another login</h3><div class="shops">${S.users.filter(u => u.st === 'Active').map(u => `<button class="press" type="button" data-a="become" data-id="${u.id}" aria-pressed="${u.id === sess.uid}"><span class="face">${initials(u.name)}</span><span><b>${esc(S.roles.find(r => r.key === u.role).name)}</b><small>${esc(u.name)}</small></span></button>`).join('')}</div></div><p class="muted">Switching without a password is only for this demo.</p>`, `<button class="btn" type="button" data-a="settings">Settings</button><button class="btn pri" type="button" data-a="askout">Sign out</button>`),
  become:d => { if (+d.id === sess.uid) return shut(); const u = S.users.find(x => x.id === +d.id); shut(); audit('Signed out'); const lang = S.set.lang; setMode(S.mode); S.set.lang = lang; signedAs(u.role, u.id); audit('Signed in'); view = ''; go(M.nav[0], true); toast(`Signed in as ${u.name}, ${roleOf().name.toLowerCase()}`); },
  askout:() => sheet('Sign out?', esc(sess.name), `<p>${S.cart.lines.length ? 'The bill on screen will be cleared.' : 'You can sign in again with any test login.'}</p>`, `<button class="btn" type="button" data-a="close">Stay</button><button class="btn pri" type="button" data-a="signout">Sign out</button>`), signout:signOut,
  signin:d => enterAs(gateMode, d.v, +d.id), gmode:(d, el) => { segPick(el); gateMode = d.v; const y = scrollY; setTimeout(() => { drawGate(true); $(`#gate [data-a=gmode][data-v=${d.v}]`)?.focus({preventScroll:true}); }, calm.matches ? 0 : 260); }, glang:d => { gateLang = d.v; drawGate(true); },
  showpw:(d, el) => { const i = $('#lpw'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; el.textContent = gateLang === 'hi' ? (on ? 'छिपाएँ' : 'दिखाएँ') : on ? 'Hide' : 'Show'; },
  forgot:() => sheet('Forgot password', '', `<p>In your shop, the owner resets it from Team, or you get a code on your registered mobile.</p><div class="note good">Every test login here uses ${PASS}.</div>`, '<button class="btn pri big" type="button" data-a="close">Got it</button>'),
  signup:() => sheet('Register a business', `${TRIAL} days free, no payment now. Opens with sample stock and bills.`, `<div class="shops" role="group">${Object.values(MODES).map(m => `<button class="press" type="button" data-a="supmode" data-v="${m.key}" aria-pressed="${m.key === gateMode}"><span class="dot">${ic(m.icon)}</span><b>${m.label}</b></button>`).join('')}</div><label class="f">Business name<input id="suname" autocomplete="off"></label><label class="f">Your name<input id="suwho" autocomplete="off"></label><p class="muted">Kept only in this tab until you reload.</p><p class="err" id="suerr" role="alert"></p>`, '<button class="btn pri big" type="button" data-a="dosignup">Create and sign in</button>'),
  supmode:d => { gateMode = d.v; $$('#sheet [data-a=supmode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === d.v)); },
  dosignup:() => { const n = $('#suname').value.trim(), w = $('#suwho').value.trim(); if (!n || !w) { $('#suerr').textContent = 'Enter the business name and your name.'; $(n ? '#suwho' : '#suname').focus(); return; } shut(); delete states[gateMode]; S = states[gateMode] = seedState(gateMode); S.set.shop.name = S.set.shop.legal = n; S.users[0].name = w; S.plan = {tier:'Premium', year:false, seats:0, st:'Trial', how:'upi', next:iso(new Date(+NOW + TRIAL * DAY)), inv:[]}; enterAs(gateMode, 'owner', 0); toast(`${n} is ready. Your ${TRIAL}-day free trial has started`); }
});
