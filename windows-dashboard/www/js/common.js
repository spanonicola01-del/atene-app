/* Utility condivise: storage, formattazione, tooltip, grafico a linee, tab, tema, orologio */
'use strict';

const $ = (sel) => document.querySelector(sel);
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem('dash.' + key); return v === null ? fallback : JSON.parse(v); }
    catch { return fallback; }
  },
  set(key, value) {
    const json = JSON.stringify(value);
    if (localStorage.getItem('dash.' + key) === json) return true; // nessuna modifica
    try { localStorage.setItem('dash.' + key, json); }
    catch { return false; }
    if (SYNC_KEYS.includes(key)) pushState(key, value);
    return true;
  },
};

/* ---------- Dati condivisi con il PC (to-do, note, link, città) ----------
   Salvati anche sul server, così PC e telefono vedono gli stessi dati. */
const SYNC_KEYS = ['todos', 'notes', 'links', 'city'];
const SERVED = location.protocol.startsWith('http');
const pushTimers = {};
function pushState(key, value) {
  if (!SERVED) return;
  clearTimeout(pushTimers[key]);
  pushTimers[key] = setTimeout(() => {
    delete pushTimers[key];
    fetch('/api/state/' + key, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) })
      .catch(() => {});
  }, 500);
}
async function pullState() {
  if (!SERVED) return;
  try {
    const r = await fetch('/api/state', { cache: 'no-store' });
    if (!r.ok) return;
    const remote = await r.json();
    let changed = false;
    for (const k of SYNC_KEYS) {
      const local = localStorage.getItem('dash.' + k);
      if (pushTimers[k]) continue; // modifica locale in corso: vince quella
      if (k in remote) {
        const v = JSON.stringify(remote[k]);
        if (v !== local) { localStorage.setItem('dash.' + k, v); changed = true; }
      } else if (local !== null) {
        pushState(k, JSON.parse(local)); // primo avvio: porta sul PC i dati già presenti in questo browser
      }
    }
    if (changed) window.dispatchEvent(new Event('state-synced'));
  } catch { /* server non raggiungibile */ }
}
pullState();
setInterval(pullState, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) pullState(); });

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const nf = (d = 0) => new Intl.NumberFormat('it-IT', { maximumFractionDigits: d, minimumFractionDigits: 0, useGrouping: 'always' });
function fmtNum(v, d = 0) {
  if (v === null || v === undefined || isNaN(v)) return '–';
  const a = Math.abs(v);
  if (a >= 1e9) return nf(1).format(v / 1e9) + ' Mrd';
  if (a >= 1e6) return nf(1).format(v / 1e6) + ' Mln';
  return nf(d).format(v);
}
function fmtRate(kbs) {
  return kbs >= 1024 ? nf(1).format(kbs / 1024) + ' MB/s' : nf(0).format(kbs) + ' KB/s';
}

/* ---------- Tooltip ---------- */
const tip = {
  el: null,
  show(html, x, y) {
    this.el = this.el || $('#tooltip');
    this.el.innerHTML = html;
    this.el.hidden = false;
    const r = this.el.getBoundingClientRect();
    let left = x + 14, top = y + 14;
    if (left + r.width > innerWidth - 8) left = x - r.width - 14;
    if (top + r.height > innerHeight - 8) top = y - r.height - 14;
    this.el.style.left = left + 'px';
    this.el.style.top = top + 'px';
  },
  hide() { if (this.el) this.el.hidden = true; },
};

/* ---------- Grafico a linee con crosshair ----------
   series: [{ name, color (var CSS), values: [] }]  times: [Date]  fmt: valore->testo */
function lineChart(container, { series, times, max, fmt }) {
  const W = container.clientWidth || 200, H = container.clientHeight || 56;
  const n = Math.max(...series.map((s) => s.values.length));
  if (n < 2) { container.innerHTML = ''; return; }
  const top = max ?? Math.max(1, ...series.flatMap((s) => s.values)) * 1.15;
  const x = (i) => (i / (n - 1)) * W;
  const y = (v) => H - 2 - (v / top) * (H - 4);
  const grid = [0.5, 1].map((f) => `<line x1="0" x2="${W}" y1="${y(top * f)}" y2="${y(top * f)}" stroke="var(--grid)" stroke-width="1"/>`).join('');
  const paths = series.map((s) => {
    const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  }).join('');
  container.innerHTML =
    `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(series.map((s) => s.name).join(', '))}">
      ${grid}${paths}
      <line class="xh" y1="0" y2="${H}" stroke="var(--text-secondary)" stroke-width="1" visibility="hidden"/>
      ${series.map((s, k) => `<circle class="dot${k}" r="4" fill="${s.color}" stroke="var(--surface-1)" stroke-width="2" visibility="hidden"/>`).join('')}
      <rect width="${W}" height="${H}" fill="transparent"/>
    </svg>`;
  const svg = container.querySelector('svg');
  const xh = svg.querySelector('.xh');
  svg.onmousemove = (e) => {
    const r = svg.getBoundingClientRect();
    const i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1))));
    xh.setAttribute('x1', x(i)); xh.setAttribute('x2', x(i)); xh.setAttribute('visibility', 'visible');
    series.forEach((s, k) => {
      const c = svg.querySelector('.dot' + k);
      c.setAttribute('cx', x(i)); c.setAttribute('cy', y(s.values[i] ?? 0)); c.setAttribute('visibility', 'visible');
    });
    const t = times[i] ? times[i].toLocaleTimeString('it-IT') : '';
    tip.show(`<div class="muted">${t}</div>` + series.map((s) =>
      `<div><span class="key" style="background:${s.color}"></span> ${esc(s.name)} <b>${fmt(s.values[i] ?? 0)}</b></div>`).join(''), e.clientX, e.clientY);
  };
  svg.onmouseleave = () => {
    tip.hide(); xh.setAttribute('visibility', 'hidden');
    svg.querySelectorAll('circle').forEach((c) => c.setAttribute('visibility', 'hidden'));
  };
}

/* ---------- Tab ---------- */
function applyTab(tab) {
  document.querySelectorAll('.tabs [data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === tab));
  document.querySelectorAll('[data-group]').forEach((c) => { c.hidden = tab !== 'all' && c.dataset.group !== tab; });
  store.set('tab', tab);
  window.dispatchEvent(new Event('resize'));
}
document.querySelectorAll('.tabs [data-tab]').forEach((b) => b.addEventListener('click', () => applyTab(b.dataset.tab)));
applyTab(store.get('tab', 'all'));

/* ---------- Tema (auto → chiaro → scuro) ---------- */
function applyTheme(t) {
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  $('#themeBtn').title = 'Tema: ' + { auto: 'automatico', light: 'chiaro', dark: 'scuro' }[t];
  store.set('theme', t);
}
$('#themeBtn').addEventListener('click', () => {
  const order = ['auto', 'light', 'dark'];
  applyTheme(order[(order.indexOf(store.get('theme', 'auto')) + 1) % 3]);
  window.dispatchEvent(new Event('resize'));
});
applyTheme(store.get('theme', 'auto'));

/* ---------- Orologio e saluto ---------- */
function tick() {
  const now = new Date();
  $('#clock').textContent = now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const d = now.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('#date').textContent = d.charAt(0).toUpperCase() + d.slice(1);
  const h = now.getHours();
  const name = store.get('userName', '');
  $('#greeting').textContent = (h < 5 ? 'Buonanotte' : h < 13 ? 'Buongiorno' : h < 18 ? 'Buon pomeriggio' : 'Buonasera') + (name ? ', ' + name : '');
}
tick();
setInterval(tick, 1000);
