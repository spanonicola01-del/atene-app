/* Parser iCalendar (.ics) minimale con espansione degli eventi ricorrenti (RRULE).
   Supporta: DTSTART/DTEND/DURATION con TZID, UTC o data intera; RRULE DAILY/WEEKLY/
   MONTHLY/YEARLY con INTERVAL, COUNT, UNTIL, BYDAY, BYMONTHDAY, BYMONTH; EXDATE;
   RECURRENCE-ID (occorrenze modificate); STATUS:CANCELLED. */
'use strict';

const ICS = (() => {
  const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const unescapeText = (s) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');

  /* Differenza (ms) tra l'ora "da orologio" di un fuso e UTC, per un istante dato */
  const dtfCache = {};
  function tzOffset(ts, tz) {
    const f = dtfCache[tz] || (dtfCache[tz] = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    const p = Object.fromEntries(f.formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ts;
  }

  function parseDate(value, params) {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value.trim());
    if (!m) return null;
    const [, y, mo, d, h, mi, s, z] = m;
    if (h === undefined) return { date: new Date(+y, mo - 1, +d), allDay: true };
    if (z) return { date: new Date(Date.UTC(+y, mo - 1, +d, +h, +mi, +s)), allDay: false };
    if (params.TZID) {
      try {
        const wall = Date.UTC(+y, mo - 1, +d, +h, +mi, +s);
        let ts = wall - tzOffset(wall, params.TZID);
        ts = wall - tzOffset(ts, params.TZID); // correzione vicino ai cambi d'ora
        return { date: new Date(ts), allDay: false };
      } catch { /* fuso non riconosciuto: uso l'ora locale */ }
    }
    return { date: new Date(+y, mo - 1, +d, +h, +mi, +s), allDay: false };
  }

  function parseDuration(v) {
    const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v || '');
    if (!m) return 0;
    const ms = (((+m[2] || 0) * 7 + (+m[3] || 0)) * 86400 + (+m[4] || 0) * 3600 + (+m[5] || 0) * 60 + (+m[6] || 0)) * 1000;
    return m[1] === '-' ? -ms : ms;
  }

  function parse(text) {
    const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
    const events = [];
    let ev = null, depth = 0;
    for (const line of lines) {
      if (line === 'BEGIN:VEVENT') { ev = { exdates: [] }; depth = 0; continue; }
      if (!ev) continue;
      if (line.startsWith('BEGIN:')) { depth++; continue; } // es. VALARM
      if (line.startsWith('END:') && depth) { depth--; continue; }
      if (line === 'END:VEVENT') { if (ev.start) events.push(ev); ev = null; continue; }
      if (depth) continue;
      const i = line.indexOf(':');
      if (i < 0) continue;
      const [name, ...ps] = line.slice(0, i).split(';');
      const value = line.slice(i + 1);
      const params = Object.fromEntries(ps.map((p) => { const k = p.indexOf('='); return [p.slice(0, k).toUpperCase(), p.slice(k + 1).replace(/^"|"$/g, '')]; }));
      switch (name.toUpperCase()) {
        case 'UID': ev.uid = value; break;
        case 'SUMMARY': ev.title = unescapeText(value); break;
        case 'LOCATION': ev.location = unescapeText(value); break;
        case 'STATUS': ev.status = value.toUpperCase(); break;
        case 'RRULE': ev.rrule = Object.fromEntries(value.split(';').map((kv) => kv.split('='))); break;
        case 'DURATION': ev.duration = parseDuration(value); break;
        case 'DTSTART': { const d = parseDate(value, params); if (d) { ev.start = d.date; ev.allDay = d.allDay; } break; }
        case 'DTEND': { const d = parseDate(value, params); if (d) ev.end = d.date; break; }
        case 'EXDATE': value.split(',').forEach((v) => { const d = parseDate(v, params); if (d) ev.exdates.push(d.date.getTime()); }); break;
        case 'RECURRENCE-ID': { const d = parseDate(value, params); if (d) ev.recurrenceId = d.date.getTime(); break; }
      }
    }
    for (const e of events) {
      const dur = e.end ? e.end - e.start : (e.duration || (e.allDay ? 86400000 : 0));
      e.durationMs = Math.max(0, dur);
    }
    return events;
  }

  /* Giorni candidati di un mese per BYDAY (es. MO, 2TU, -1FR) */
  function monthDaysByDay(y, mo, byday) {
    const out = [];
    const last = new Date(y, mo + 1, 0).getDate();
    for (const tok of byday) {
      const m = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(tok);
      if (!m) continue;
      const wd = DAYS.indexOf(m[2]);
      const all = [];
      for (let d = 1; d <= last; d++) if (new Date(y, mo, d).getDay() === wd) all.push(d);
      if (!m[1]) out.push(...all);
      else { const n = +m[1]; const d = n > 0 ? all[n - 1] : all[all.length + n]; if (d) out.push(d); }
    }
    return [...new Set(out)].sort((a, b) => a - b);
  }

  /* Tutte le date di inizio dell'evento che cadono in [from, to) */
  function startsBetween(ev, from, to) {
    const s = ev.start;
    if (!ev.rrule) return s < to && s.getTime() + Math.max(ev.durationMs, 1) > from ? [s] : [];
    const r = ev.rrule;
    const freq = r.FREQ, interval = Math.max(1, +r.INTERVAL || 1);
    const count = r.COUNT ? +r.COUNT : Infinity;
    const until = r.UNTIL ? parseDate(r.UNTIL, {}).date : null;
    const byday = r.BYDAY ? r.BYDAY.split(',') : null;
    const bymd = r.BYMONTHDAY ? r.BYMONTHDAY.split(',').map(Number) : null;
    const months = r.BYMONTH ? r.BYMONTH.split(',').map((x) => x - 1) : [s.getMonth()];
    const H = s.getHours(), Mi = s.getMinutes(), Se = s.getSeconds();
    const at = (y, mo, d) => new Date(y, mo, d, H, Mi, Se);
    const out = [];
    let n = 0;

    const emit = (d) => {
      if (d < s) return true;
      if ((until && d > until) || n >= count || d >= to) return false;
      n++;
      if (d.getTime() + Math.max(ev.durationMs, 1) > from && !ev.exdates.includes(d.getTime())) out.push(d);
      return true;
    };
    const dayList = (y, mo) => {
      const last = new Date(y, mo + 1, 0).getDate();
      if (byday) return monthDaysByDay(y, mo, byday);
      if (bymd) return bymd.map((d) => (d < 0 ? last + 1 + d : d)).filter((d) => d >= 1 && d <= last).sort((a, b) => a - b);
      return s.getDate() <= last ? [s.getDate()] : [];
    };

    for (let p = 0; p < 20000; p++) {
      let cands = [];
      if (freq === 'DAILY') cands = [at(s.getFullYear(), s.getMonth(), s.getDate() + p * interval)];
      else if (freq === 'WEEKLY') {
        const wk = (s.getDay() + 6) % 7; // lunedì = 0
        const monday = new Date(s.getFullYear(), s.getMonth(), s.getDate() - wk + p * 7 * interval);
        const wds = byday ? byday.map((t) => (DAYS.indexOf(t.slice(-2)) + 6) % 7).sort() : [wk];
        cands = wds.map((o) => at(monday.getFullYear(), monday.getMonth(), monday.getDate() + o));
      } else if (freq === 'MONTHLY') {
        const base = new Date(s.getFullYear(), s.getMonth() + p * interval, 1);
        cands = dayList(base.getFullYear(), base.getMonth()).map((d) => at(base.getFullYear(), base.getMonth(), d));
      } else if (freq === 'YEARLY') {
        const y = s.getFullYear() + p * interval;
        for (const mo of months) {
          const days = byday || bymd ? dayList(y, mo) : (new Date(y, mo + 1, 0).getDate() >= s.getDate() ? [s.getDate()] : []);
          cands.push(...days.map((d) => at(y, mo, d)));
        }
      } else break;
      let go = true;
      for (const c of cands) if (!(go = emit(c))) break;
      if (!go) break;
      // periodo vuoto (es. giorno 31 in un mese corto): fermati se il periodo è già oltre la fine
      const ps = freq === 'YEARLY' ? new Date(s.getFullYear() + p * interval, 0, 1)
        : freq === 'MONTHLY' ? new Date(s.getFullYear(), s.getMonth() + p * interval, 1) : null;
      if (ps && ps >= to) break;
    }
    return out;
  }

  /* Occorrenze di tutti gli eventi in [from, to), ordinate per inizio */
  function occurrences(events, from, to, extra = {}) {
    const overridden = new Set(events.filter((e) => e.recurrenceId).map((e) => e.uid + '|' + e.recurrenceId));
    const out = [];
    for (const e of events) {
      if (e.status === 'CANCELLED') continue;
      for (const st of startsBetween(e, from, to)) {
        if (e.rrule && overridden.has(e.uid + '|' + st.getTime())) continue;
        out.push({ title: e.title || '(senza titolo)', location: e.location || '', allDay: e.allDay,
          start: st, end: new Date(st.getTime() + e.durationMs), ...extra });
      }
    }
    return out.sort((a, b) => a.start - b.start || b.allDay - a.allDay);
  }

  return { parse, occurrences };
})();

if (typeof module !== 'undefined') module.exports = ICS;
