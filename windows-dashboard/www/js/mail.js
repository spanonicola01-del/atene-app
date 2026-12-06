/* Posta: legge /api/mail dal server locale (configurato con Configura-Posta.bat) */
'use strict';

function fmtMailDate(iso) {
  if (!iso) return '';
  const d = new Date(iso), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const days = (now - d) / 86400000;
  if (days < 6) return d.toLocaleDateString('it-IT', { weekday: 'short' });
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}

function mailNotice(html) {
  $('#mailList').innerHTML = `<li class="notice small">${html}</li>`;
  $('#mailBadge').hidden = true;
}

const safeUrl = (u) => (typeof u === 'string' && /^https:\/\//i.test(u) ? u : null);

async function loadMail() {
  if (!location.protocol.startsWith('http')) {
    mailNotice('Avvia la dashboard con <b>Avvia-Dashboard.bat</b> per vedere la posta.');
    return;
  }
  let m;
  try {
    const r = await fetch('/api/mail', { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    m = await r.json();
  } catch {
    mailNotice('Server della dashboard non raggiungibile.');
    return;
  }
  if (!m.configured) {
    mailNotice('Nessuna casella collegata. Esegui <b>Configura-Posta.bat</b> e riavvia la dashboard.');
    return;
  }
  $('#mailAccount').textContent = m.account || '';
  const web = safeUrl(m.web);
  $('#mailOpen').hidden = !web;
  if (web) $('#mailOpen').href = web;
  if (m.error) {
    mailNotice('Impossibile leggere la posta: ' + esc(m.error));
    return;
  }
  const badge = $('#mailBadge');
  badge.hidden = !m.unread;
  badge.textContent = m.unread > 99 ? '99+' : m.unread;
  badge.title = `${m.unread} non lette`;
  document.title = m.unread ? `(${m.unread}) Dashboard Windows` : 'Dashboard Windows';

  if (!m.messages?.length) { $('#mailList').innerHTML = '<li class="muted">Posta in arrivo vuota 🎉</li>'; return; }
  $('#mailList').innerHTML = m.messages.map((x) => {
    const inner = `<span class="from">${esc(x.from || x.address || '(sconosciuto)')}</span>
      <span class="when">${esc(fmtMailDate(x.date))}</span>
      <span class="subj">${esc(x.subject || '(nessun oggetto)')}</span>`;
    const link = safeUrl(x.link) || web;
    const body = link
      ? `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer" title="${esc(x.address || '')}">${inner}</a>`
      : `<div class="item" title="${esc(x.address || '')}">${inner}</div>`;
    return `<li class="${x.unread ? 'unread' : ''}">${body}</li>`;
  }).join('');
}

loadMail();
setInterval(loadMail, 60 * 1000);
