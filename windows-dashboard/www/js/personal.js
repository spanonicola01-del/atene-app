/* Widget personali: meteo, to-do, note, link rapidi, calendario */
'use strict';

/* ---------- Meteo (Open-Meteo, gratuito, senza chiave) ---------- */
const WMO = {
  0: ['☀️', 'Sereno'], 1: ['🌤️', 'Poco nuvoloso'], 2: ['⛅', 'Parz. nuvoloso'], 3: ['☁️', 'Coperto'],
  45: ['🌫️', 'Nebbia'], 48: ['🌫️', 'Nebbia'], 51: ['🌦️', 'Pioviggine'], 53: ['🌦️', 'Pioviggine'], 55: ['🌦️', 'Pioviggine'],
  61: ['🌧️', 'Pioggia debole'], 63: ['🌧️', 'Pioggia'], 65: ['🌧️', 'Pioggia forte'], 71: ['🌨️', 'Neve debole'],
  73: ['🌨️', 'Neve'], 75: ['❄️', 'Neve forte'], 80: ['🌦️', 'Rovesci'], 81: ['🌧️', 'Rovesci'], 82: ['⛈️', 'Rovesci forti'],
  95: ['⛈️', 'Temporale'], 96: ['⛈️', 'Temporale'], 99: ['⛈️', 'Temporale'],
};
const wmo = (c) => WMO[c] || ['🌡️', ''];

async function findCity(name) {
  const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=it&name=' + encodeURIComponent(name));
  const j = await r.json();
  if (!j.results?.length) throw new Error('Città non trovata');
  const c = j.results[0];
  return { name: c.name, lat: c.latitude, lon: c.longitude };
}

async function loadWeather() {
  const box = $('#weather');
  const city = store.get('city', { name: 'Roma', lat: 41.89, lon: 12.48 });
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}` +
      '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=5';
    const j = await (await fetch(url)).json();
    const c = j.current;
    const [ic, desc] = wmo(c.weather_code);
    const days = j.daily.time.map((t, i) => {
      const dn = new Date(t + 'T12:00').toLocaleDateString('it-IT', { weekday: 'short' });
      return `<div><div class="muted">${esc(dn)}</div><div class="ic">${wmo(j.daily.weather_code[i])[0]}</div>
        <div>${Math.round(j.daily.temperature_2m_max[i])}° <span class="muted">${Math.round(j.daily.temperature_2m_min[i])}°</span></div></div>`;
    }).join('');
    box.innerHTML = `<div class="now"><span class="icon">${ic}</span><span class="temp">${Math.round(c.temperature_2m)}°</span>
      <div><b>${esc(city.name)}</b><div class="muted">${esc(desc)} · percepita ${Math.round(c.apparent_temperature)}°</div>
      <div class="muted small">Umidità ${c.relative_humidity_2m}% · Vento ${Math.round(c.wind_speed_10m)} km/h</div></div></div>
      <div class="forecast">${days}</div>`;
  } catch {
    box.innerHTML = '<span class="muted">Meteo non disponibile (sei offline?)</span>';
  }
}
$('#cityBtn').addEventListener('click', async () => {
  const name = prompt('Città per il meteo:', store.get('city', { name: 'Roma' }).name);
  if (!name || !name.trim()) return;
  try { store.set('city', await findCity(name.trim().slice(0, 80))); loadWeather(); }
  catch (e) { alert(e.message); }
});
loadWeather();
setInterval(loadWeather, 30 * 60 * 1000);

/* ---------- To-do ---------- */
let todos = store.get('todos', []);
function renderTodos(save = true) {
  const ul = $('#todoList');
  ul.innerHTML = todos.map((t, i) => `<li class="${t.done ? 'done' : ''}">
    <input type="checkbox" data-i="${i}" ${t.done ? 'checked' : ''} aria-label="Completata">
    <span>${esc(t.text)}</span><button data-del="${i}" aria-label="Elimina">✕</button></li>`).join('');
  const open = todos.filter((t) => !t.done).length;
  $('#todoCount').textContent = todos.length ? `${open} da fare` : '';
  if (save) store.set('todos', todos);
}
$('#todoForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('#todoInput').value.trim();
  if (!v) return;
  todos.unshift({ text: v.slice(0, 200), done: false });
  $('#todoInput').value = '';
  renderTodos();
});
$('#todoList').addEventListener('click', (e) => {
  if (e.target.dataset.del !== undefined) { todos.splice(+e.target.dataset.del, 1); renderTodos(); }
  else if (e.target.dataset.i !== undefined) { todos[+e.target.dataset.i].done = e.target.checked; renderTodos(); }
});
$('#todoClear').addEventListener('click', () => { todos = todos.filter((t) => !t.done); renderTodos(); });
renderTodos(false);

/* ---------- Note ---------- */
const notes = $('#notes');
notes.value = store.get('notes', '');
let noteTimer;
notes.addEventListener('input', () => {
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => {
    $('#noteSaved').textContent = store.set('notes', notes.value) ? 'Salvato' : 'Errore salvataggio';
    setTimeout(() => ($('#noteSaved').textContent = ''), 1500);
  }, 400);
});

/* ---------- Link rapidi ---------- */
let links = store.get('links', [
  { name: 'Gmail', url: 'https://mail.google.com' },
  { name: 'Calendar', url: 'https://calendar.google.com' },
  { name: 'Drive', url: 'https://drive.google.com' },
  { name: 'YouTube', url: 'https://youtube.com' },
  { name: 'Claude', url: 'https://claude.ai' },
]);
let editing = false;
function renderLinks(save = true) {
  $('#links').innerHTML = links.map((l, i) => {
    const initial = esc((l.name || '?').charAt(0).toUpperCase());
    return `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
      <span class="hero small-hero" aria-hidden="true">${initial}</span>${esc(l.name)}
      ${editing ? `<button class="del" data-del="${i}" aria-label="Rimuovi ${esc(l.name)}">✕</button>` : ''}</a>`;
  }).join('');
  $('#linkForm').hidden = !editing;
  $('#linkEdit').textContent = editing ? 'Fine' : 'Modifica';
  if (save) store.set('links', links);
}
$('#linkEdit').addEventListener('click', () => { editing = !editing; renderLinks(false); });
$('#links').addEventListener('click', (e) => {
  if (e.target.dataset.del !== undefined) { e.preventDefault(); links.splice(+e.target.dataset.del, 1); renderLinks(); }
});
$('#linkForm').addEventListener('submit', (e) => {
  e.preventDefault();
  let url = $('#linkUrl').value.trim();
  const name = $('#linkName').value.trim();
  if (!url || !name) return;
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  try { new URL(url); } catch { alert('Indirizzo non valido'); return; }
  links.push({ name: name.slice(0, 40), url });
  $('#linkName').value = ''; $('#linkUrl').value = '';
  renderLinks();
});
renderLinks(false);

/* ---------- Calendario ---------- */
let calRef = new Date();
function renderCalendar() {
  const y = calRef.getFullYear(), m = calRef.getMonth();
  const title = calRef.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  $('#calTitle').textContent = title.charAt(0).toUpperCase() + title.slice(1);
  const first = (new Date(y, m, 1).getDay() + 6) % 7; // lunedì = 0
  const today = new Date();
  let html = ['Lu', 'Ma', 'Me', 'Gi', 'Ve', 'Sa', 'Do'].map((d) => `<div class="dow">${d}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const d = new Date(y, m, 1 - first + i);
    const cls = d.getMonth() !== m ? 'other' : d.toDateString() === today.toDateString() ? 'today' : '';
    const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    html += `<button type="button" class="d ${cls}" data-day="${key}">${d.getDate()}</button>`;
  }
  $('#calendar').innerHTML = html;
  window.onCalendarRendered?.(new Date(y, m, 1 - first), new Date(y, m, 1 - first + 42));
}
$('#calPrev').addEventListener('click', () => { calRef = new Date(calRef.getFullYear(), calRef.getMonth() - 1, 1); renderCalendar(); });
$('#calNext').addEventListener('click', () => { calRef = new Date(calRef.getFullYear(), calRef.getMonth() + 1, 1); renderCalendar(); });
renderCalendar();

/* ---------- Aggiornamento quando arrivano dati dal PC/telefono ---------- */
window.addEventListener('state-synced', () => {
  todos = store.get('todos', []); renderTodos(false);
  if (document.activeElement !== notes) notes.value = store.get('notes', '');
  links = store.get('links', links); renderLinks(false);
  loadWeather();
});
