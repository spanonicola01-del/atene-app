/* Google Calendar: legge i feed iCal da /api/calendar e li mostra in agenda e sul calendario */
'use strict';

let calEvents = [];       // [{ events, name, color }]
let calSelected = null;   // giorno selezionato (Date) o null = prossimi giorni
let calRange = null;      // intervallo visibile della griglia mese

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const calClass = (c) => 'cal' + (/^[1-8]$/.test(String(c)) ? c : '1');

function allOccurrences(from, to) {
  return calEvents.flatMap((c) => ICS.occurrences(c.events, from, to, { cal: c.name, color: c.color }))
    .sort((a, b) => a.start - b.start || b.allDay - a.allDay);
}

function fmtTime(o) {
  if (o.allDay) return 'Tutto il giorno';
  const t = (d) => d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  return o.end > o.start ? `${t(o.start)}–${t(o.end)}` : t(o.start);
}

function dayLabel(d) {
  const today = startOfDay(new Date());
  const diff = Math.round((startOfDay(d) - today) / 86400000);
  if (diff === 0) return 'Oggi';
  if (diff === 1) return 'Domani';
  return d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
}

function renderAgenda() {
  const box = $('#agenda');
  if (!calEvents.length) return;
  const now = new Date();
  let from, to, max;
  if (calSelected) { from = calSelected; to = addDays(calSelected, 1); max = 50; }
  else { from = now; to = addDays(startOfDay(now), 15); max = 15; }
  $('#agendaTitle').textContent = calSelected ? dayLabel(calSelected) : 'Prossimi impegni';
  $('#agendaAll').hidden = !calSelected;

  const occ = allOccurrences(from, to).slice(0, max);
  if (!occ.length) {
    box.innerHTML = `<span class="muted">${calSelected ? 'Nessun impegno in questo giorno.' : 'Nessun impegno nelle prossime due settimane.'}</span>`;
    return;
  }
  let html = '', last = '';
  for (const o of occ) {
    // un evento di più giorni già iniziato viene mostrato sotto il giorno corrente
    const shown = o.start < from ? startOfDay(from) : o.start;
    const k = dayKey(shown);
    if (k !== last) { html += `<div class="day">${esc(dayLabel(shown))}</div>`; last = k; }
    const live = !o.allDay && o.start <= now && o.end > now;
    html += `<div class="ev ${live ? 'now' : ''} ${calClass(o.color)}" title="${esc(o.cal)}">
      <span class="bar"></span><span class="t">${live ? 'Adesso' : esc(fmtTime(o))}</span>
      <div><div>${esc(o.title)}</div>${o.location ? `<div class="loc">📍 ${esc(o.location)}</div>` : ''}</div></div>`;
  }
  box.innerHTML = html;
}

/* Pallini sui giorni del mese con impegni (max 3 colori) */
function decorateCalendar() {
  if (!calRange) return;
  document.querySelectorAll('#calendar .d').forEach((b) => b.classList.toggle('sel', !!calSelected && b.dataset.day === dayKey(calSelected)));
  if (!calEvents.length) return;
  const byDay = {};
  for (const o of allOccurrences(calRange.from, calRange.to)) {
    // segna ogni giorno coperto dall'evento (fine esclusiva)
    const endT = o.end > o.start ? o.end : new Date(o.start.getTime() + 1);
    for (let d = startOfDay(o.start); d < endT && d < calRange.to; d = addDays(d, 1)) {
      (byDay[dayKey(d)] ||= new Set()).add(calClass(o.color));
    }
  }
  document.querySelectorAll('#calendar .d').forEach((b) => {
    const set = byDay[b.dataset.day];
    b.querySelector('.dots')?.remove();
    if (set) {
      b.insertAdjacentHTML('beforeend', `<span class="dots">${[...set].slice(0, 3).map((c) => `<i class="${c}"></i>`).join('')}</span>`);
      b.setAttribute('aria-label', `${b.textContent.trim()}: ci sono impegni`);
    }
  });
}

window.onCalendarRendered = (from, to) => { calRange = { from, to }; decorateCalendar(); };
renderCalendar(); // la griglia era già stata disegnata prima che questo script fosse caricato

$('#calendar').addEventListener('click', (e) => {
  const b = e.target.closest('.d');
  if (!b) return;
  const [y, m, d] = b.dataset.day.split('-').map(Number);
  const day = new Date(y, m - 1, d);
  calSelected = calSelected && dayKey(calSelected) === dayKey(day) ? null : day;
  decorateCalendar(); renderAgenda();
});
$('#agendaAll').addEventListener('click', () => { calSelected = null; decorateCalendar(); renderAgenda(); });

async function loadCalendar() {
  const box = $('#agenda');
  if (!location.protocol.startsWith('http')) {
    box.innerHTML = '<div class="notice small">Avvia la dashboard con <b>Avvia-Dashboard.bat</b> per vedere Google Calendar.</div>';
    return;
  }
  let data;
  try {
    const r = await fetch('/api/calendar', { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    data = await r.json();
  } catch {
    box.innerHTML = '<div class="notice small">Server della dashboard non raggiungibile.</div>';
    return;
  }
  if (!data.configured) {
    box.innerHTML = '<div class="notice small">Nessun calendario collegato. Esegui <b>Configura-Calendario.bat</b> e riavvia la dashboard.</div>';
    return;
  }
  const errors = [];
  calEvents = (data.calendars || []).map((c) => {
    if (c.error || !c.ics) { errors.push(`${c.name}: ${c.error || 'vuoto'}`); return null; }
    try { return { name: c.name, color: c.color, events: ICS.parse(c.ics) }; }
    catch { errors.push(`${c.name}: formato non valido`); return null; }
  }).filter(Boolean);

  $('#agendaCals').innerHTML = calEvents.length > 1
    ? calEvents.map((c) => `<span class="${calClass(c.color)}"><span class="key" style="background:var(--c)"></span> ${esc(c.name)}</span>`).join('')
    : '';
  if (!calEvents.length) {
    box.innerHTML = `<div class="notice small">Impossibile leggere i calendari.<br>${errors.map(esc).join('<br>')}</div>`;
    return;
  }
  renderAgenda();
  decorateCalendar();
  if (errors.length) box.insertAdjacentHTML('beforeend', `<div class="notice small">${errors.map(esc).join('<br>')}</div>`);
}

loadCalendar();
setInterval(loadCalendar, 5 * 60 * 1000);
setInterval(renderAgenda, 60 * 1000); // aggiorna "Adesso"
