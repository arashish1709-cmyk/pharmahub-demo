/* Shared helpers: formatting, medicine glyphs, the strip, segmented controls */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf0 = new Intl.NumberFormat('en-IN', {maximumFractionDigits:0});
const nf2 = new Intl.NumberFormat('en-IN', {minimumFractionDigits:2, maximumFractionDigits:2});
const inr = n => (n < 0 ? '−₹' : '₹') + nf0.format(Math.abs(Math.round(n)));
const inr2 = n => (n < 0 ? '−₹' : '₹') + nf2.format(Math.abs(n));
const inrS = n => { const a = Math.abs(n); return a >= 1e7 ? '₹' + (n/1e7).toFixed(2) + ' Cr' : a >= 1e5 ? '₹' + (n/1e5).toFixed(2) + ' L' : inr(n); };
const plural = (n, one, many) => `${nf0.format(n)} ${n === 1 ? one : many || one + 's'}`;
const calm = matchMedia('(prefers-reduced-motion:reduce)');

const ICON = {
  today:'<path d="M4 11.5 12 4l8 7.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="M9.5 20.5V14h5v6.5"/>',
  bill:'<path d="M6 3.5h12v17l-2.4-1.6-1.8 1.6-1.8-1.6-1.8 1.6-1.8-1.6L6 20.5z"/><path d="M9.5 8.5h5M9.5 12.5h5"/>',
  stock:'<rect x="3.2" y="8.2" width="17.6" height="7.6" rx="3.8" transform="rotate(-45 12 12)"/><path d="m9.3 9.3 5.4 5.4"/>',
  expiry:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.2l3.4 2"/>',
  buy:'<path d="M3 6.5h11v10H3zM14 10h3.8L21 13.2v3.3h-7z"/><circle cx="7" cy="17.5" r="1.9"/><circle cx="17" cy="17.5" r="1.9"/>',
  khata:'<path d="M5 5.5A2 2 0 0 1 7 3.5h12v17H7a2 2 0 0 1-2-2z"/><path d="M5 18.5a2 2 0 0 1 2-2h12M9 8h6"/>',
  reports:'<path d="M4 20h16M7 20v-6M12 20V6M17 20v-9"/>',
  requests:'<rect x="5" y="4.5" width="14" height="16" rx="2.5"/><path d="M9 4.5V3h6v1.5M9 10h6M9 14h4"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>', more:'<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>', x:'<path d="m6 6 12 12M18 6 6 18"/>', check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  right:'<path d="m9 5 7 7-7 7"/>', down:'<path d="m6 9 6 6 6-6"/>', print:'<path d="M7 8V3.5h10V8M7 17H4V8h16v9h-3"/><path d="M7 14h10v6.5H7z"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
  file:'<path d="M6 3.5h8L18.5 8v12.5H6z"/><path d="M14 3.5V8h4.5"/>', user:'<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  bell:'<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5h4"/>',
  sales:'<path d="M4 5.5h16v13H4z"/><path d="M4 9.5h16M8 14h3"/>', gst:'<path d="M6 18 18 6"/><circle cx="8" cy="8" r="2.6"/><circle cx="16" cy="16" r="2.6"/>',
  team:'<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19.5a6 6 0 0 1 12 0M15.5 5.6a3.3 3.3 0 0 1 0 5.8M17.5 14.2a6 6 0 0 1 3.5 5.3"/>',
  store:'<path d="M4 9.5 5.5 4h13L20 9.5M5 11v9h14v-9"/><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M10 20v-5h4v5"/>',
  hospital:'<rect x="4" y="4" width="16" height="16.5" rx="2.5"/><path d="M12 7.5v6M9 10.5h6M9.5 20.5V17h5v3.5"/>',
  wholesale:'<path d="M3 9 12 4l9 5v11H3z"/><path d="M7 20v-7h10v7M7 16.5h10"/>',
  stores:'<rect x="3.5" y="4" width="7" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="6.5" rx="1.8"/><path d="M14 7.2h3.2v3M10 16.8H6.8v-3"/>',
  registers:'<path d="M12 3.5 19 6v5.6c0 4.2-2.8 7.4-7 8.9-4.2-1.5-7-4.7-7-8.9V6z"/><path d="m9 12 2.2 2.2L15.2 10"/>',
  scan:'<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M8 8.5v7M11 8.5v7M13.5 8.5v7M16.2 8.5v7"/>'
};
const ic = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
/* GreenMinds G and m in white, with the PharmaHub capsule in place of the leaf. Same drawing as logo.svg */
const LOGO = `<svg width="40" height="40" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="27" fill="#46b08d"/><g fill="#fff"><path d="M55.7 11.4A39 39 0 1 0 79.3 24.3L74.8 34.2A28.8 28.8 0 1 1 49.3 21.9Q57.6 17.6 55.7 11.4Z"/><path transform="rotate(-30 47.7 49.6)" d="M39.3 66.1C35.4 62 33.4 56.6 33.4 50.8C33.4 40.6 39.4 33.2 46.9 33.2C55.4 33.2 62 42 62 52.7C62 55.7 61.4 58.6 60.4 61C58.6 60.6 54.3 57.2 54.6 55.2C55.4 47.4 52 40.6 46.9 40.6C43.4 40.6 40.7 45 40.7 50.8C40.7 54 41.5 56.8 42.8 59.1C43.4 61 40.6 66 39.3 66.1Z"/></g><g transform="rotate(-38.3 69 32.6)"><rect x="54.5" y="26.6" width="29" height="12" rx="6" fill="#fff" stroke="#46b08d" stroke-width="5" paint-order="stroke"/><path d="M69 26.6H60.5a6 6 0 0 0 0 12H69z" fill="#bdebd8"/></g></svg>
`;

/* Each medicine is drawn in its own colour and form, so staff can recognise it at a glance */
function glyph(m, s = 40) {
  const a = m.c1, b = m.c2, sh = 'rgb(10 30 25/.16)';
  const g = {
    tab:`<circle cx="20" cy="20" r="12.5" fill="${a}" stroke="rgb(60 85 78/.38)"/><path d="M20 32.5a12.5 12.5 0 0 0 0-25c5 4 6 20 0 25z" fill="${sh}"/><path d="M11 20h18" stroke="${sh}" stroke-width="2"/>`,
    cap:`<g transform="rotate(-40 20 20)"><rect x="5" y="13" width="30" height="14" rx="7" fill="${a}" stroke="rgb(60 85 78/.3)"/><path d="M20 13h8a7 7 0 0 1 0 14h-8z" fill="${b}"/><path d="M10 16.5h18" stroke="#fff" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/></g>`,
    syr:`<rect x="15" y="4" width="10" height="7" rx="2" fill="${b}" stroke="rgb(60 85 78/.3)"/><path d="M13 14q0-2 3-3h8q3 1 3 3v19a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3z" fill="${a}" stroke="rgb(60 85 78/.3)"/><rect x="13" y="19" width="14" height="10" fill="#fff" fill-opacity=".85"/>`,
    inj:`<rect x="15" y="5" width="10" height="6" rx="1.5" fill="${b}"/><path d="M14 14l2-3h8l2 3v18a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3z" fill="#d5e4e4"/><path d="M14 21h12v11a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3z" fill="${a}"/>`,
    tube:`<g transform="rotate(35 20 20)"><path d="M12 6h16l-2 22H14z" fill="${a}"/><rect x="15.5" y="28" width="9" height="7" rx="1.5" fill="${b}"/><path d="M14.5 13h11" stroke="#fff" stroke-opacity=".7" stroke-width="3"/></g>`,
    pkt:`<rect x="9" y="6" width="22" height="28" rx="2.5" fill="${a}"/><path d="M9 11h22M9 29h22" stroke="${sh}" stroke-width="1.5"/><circle cx="20" cy="20" r="5.5" fill="${b}"/>`
  }[m.form];
  return `<svg class="glyph" width="${s}" height="${s}" viewBox="0 0 40 40" aria-hidden="true">${g}</svg>`;
}
const stripCols = p => p <= 4 ? 2 : p <= 6 ? 3 : p % 5 === 0 ? 5 : p % 7 === 0 ? 7 : 4;
/* on: how many tablets are still in / chosen. act: data-a name when pockets are tappable */
function strip(m, on, {size = 40, act = '', id = '', label = i => `Tablet ${i}`} = {}) {
  let h = '';
  for (let i = 1; i <= m.pack; i++) {
    const c = `pocket ${m.form === 'cap' ? 'cap' : ''} ${i > on ? 'out' : ''}`;
    h += act ? `<button type="button" class="${c}" data-a="${act}" data-id="${id}" data-n="${i}" aria-label="${label(i)}" aria-pressed="${i <= on}"><i></i></button>` : `<span class="${c}"><i></i></span>`;
  }
  return `<div class="strip" style="--cols:${stripCols(m.pack)};--size:${size}px;--gap:${Math.round(size*.24)}px;--pad:${Math.round(size*.36)}px;--c1:${m.c1};--c2:${m.c2}">${h}</div>`;
}
const seg = (act, opts, cur, cls = '') => `<div class="seg ${cls}" role="group"><span class="thumb"></span>${opts.map(([v, l]) => `<button type="button" data-a="${act}" data-v="${v}" aria-pressed="${v === cur}">${l}</button>`).join('')}</div>`;
function placeThumbs(root = document, animate = false) {
  root.querySelectorAll('.seg').forEach(s => {
    const on = s.querySelector('[aria-pressed=true]'), t = s.querySelector('.thumb'); if (!on || !t || !on.offsetWidth) return;
    if (!animate) t.style.transition = 'none';
    t.style.width = on.offsetWidth + 'px'; t.style.transform = `translateX(${on.offsetLeft}px)`;
    if (!animate) { t.offsetWidth; t.style.transition = ''; }
    const c = s.parentElement; if (c.classList.contains('chips') && c.scrollWidth > c.clientWidth) c.scrollTo({left:on.offsetLeft - (c.clientWidth - on.offsetWidth) / 2, behavior:animate ? 'smooth' : 'auto'});
  });
}
function segPick(btn) { btn.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === btn)); placeThumbs(btn.closest('.seg').parentElement, true); }
/* Numbers glide to their new value; a new change picks up from wherever the last one was */
function glide(el, to, fmt = inr) {
  if (!el) return; const from = el._v ?? to; el._v = from; el._to = to; cancelAnimationFrame(el._r);
  if (from === to || calm.matches || document.hidden) { el._v = to; el.textContent = fmt(to); return; }
  const t0 = performance.now(); const step = t => { const p = Math.min(1, (t - t0) / 380), e = 1 - (1 - p) ** 4; el._v = from + (to - from) * e; el.textContent = fmt(p === 1 ? to : el._v); if (p < 1) el._r = requestAnimationFrame(step); else el._v = to; };
  el._r = requestAnimationFrame(step);
}
function setTheme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem('ph-look', t); } catch {} }
let theme = 'light'; try { theme = localStorage.getItem('ph-look') || 'light'; } catch {} setTheme(theme);
