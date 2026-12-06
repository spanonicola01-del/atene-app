/* Pulsante "Apri sul telefono": mostra il QR code per collegarsi dalla stessa rete Wi-Fi */
'use strict';

async function phoneInfo() {
  const r = await fetch('/api/phone', { cache: 'no-store' });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

function qrSvg(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 3, scalable: true });
}

async function openPhoneDialog() {
  const body = $('#phoneBody');
  body.innerHTML = '<span class="muted">Caricamento…</span>';
  $('#phoneDlg').showModal();
  let info;
  try { info = await phoneInfo(); } catch { body.innerHTML = '<div class="notice">Server della dashboard non raggiungibile.</div>'; return; }

  if (!info.enabled) {
    body.innerHTML = `<p>Per aprire la dashboard dal telefono (stessa rete Wi-Fi di casa):</p>
      <ol><li>Esegui <b>Telefono-Attiva.bat</b> e accetta la richiesta di Windows (una sola volta).</li>
      <li>Riavvia la dashboard.</li><li>Torna qui: comparirà il QR code da inquadrare.</li></ol>
      <p class="muted small">Per usarla anche <b>fuori casa</b> esegui invece <b>Tailscale-Configura.bat</b>: fa anche questo passo.</p>`;
    return;
  }
  const ts = info.tailscale || {};
  const lan = info.urls || [];
  if (!lan.length && !ts.url) {
    body.innerHTML = '<div class="notice">Il PC non risulta collegato a una rete (Wi-Fi, cavo o Tailscale).</div>';
    return;
  }
  const warn = info.publicNetworks?.length
    ? `<div class="notice small">La rete <b>${esc(info.publicNetworks.join(', '))}</b> è impostata come <b>Pubblica</b>: dalla Wi-Fi
       di casa il telefono non riuscirà a collegarsi. Se è la rete di casa, impostala come <b>Privata</b> (Impostazioni › Rete e Internet).</div>` : '';
  const qrBlock = (url, label) => `<div class="qr-label">${label}</div>
    <div class="qr" role="img" aria-label="QR code: ${esc(label.replace(/<[^>]+>/g, ''))}">${qrSvg(url)}</div>`;

  let html = '';
  if (ts.url) {
    html += `<ol><li>Sul telefono installa l'app <b>Tailscale</b>, accedi con lo stesso account del PC e attivala.</li>
      <li>Inquadra il codice con la <b>fotocamera</b> e tocca il link.</li>
      <li>Nel browser scegli <i>Aggiungi a schermata Home</i>.</li></ol>
      ${qrBlock(ts.url, '🌍 <b>Ovunque</b> (Tailscale: casa, 4G, fuori)')}`;
    if (lan.length) {
      html += `<details class="small"><summary>Telefono senza Tailscale? Codice solo per la Wi-Fi di casa</summary>
        ${lan.map((u) => qrBlock(u, '🏠 Solo Wi-Fi di casa')).join('')}${warn}</details>`;
    }
  } else {
    html += `<ol><li>Collega il telefono alla <b>stessa rete Wi-Fi</b> del PC.</li>
      <li>Inquadra il codice con la <b>fotocamera</b> e tocca il link.</li>
      <li>Nel browser scegli <i>Aggiungi a schermata Home</i>.</li></ol>
      ${qrBlock(lan[0], '🏠 Wi-Fi di casa')}${warn}
      ${lan.length > 1 ? `<details class="small"><summary>Non funziona? Prova un altro indirizzo</summary>${lan.slice(1).map((u) => qrBlock(u, '🏠 Wi-Fi di casa')).join('')}</details>` : ''}
      <div class="notice small">${ts.installed
        ? 'Tailscale è installato ma non connesso: aprilo dall\'icona vicino all\'orologio e accedi, poi riapri questa finestra.'
        : 'Vuoi usarla anche <b>fuori casa</b>? Esegui <b>Tailscale-Configura.bat</b>.'}</div>`;
  }
  html += `<p class="muted small">Il codice contiene una chiave segreta: non mostrarlo ad altri. Funziona solo con il PC acceso
    e la dashboard avviata. Per revocare l'accesso a tutti i telefoni esegui <b>Telefono-Disattiva.bat</b>.</p>`;
  body.innerHTML = html;
}

$('#phoneBtn').addEventListener('click', openPhoneDialog);
$('#phoneClose').addEventListener('click', () => $('#phoneDlg').close());

// Il pulsante compare solo sul PC (non quando la dashboard è già aperta dal telefono)
if (location.protocol.startsWith('http')) {
  phoneInfo().then((i) => { $('#phoneBtn').hidden = !!i.remote; }).catch(() => {});
}
