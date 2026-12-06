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
      <li>Riavvia la dashboard.</li><li>Torna qui: comparirà il QR code da inquadrare.</li></ol>`;
    return;
  }
  if (!info.urls?.length) {
    body.innerHTML = '<div class="notice">Il PC non risulta collegato a una rete locale (Wi-Fi o cavo).</div>';
    return;
  }
  const warn = info.publicNetworks?.length
    ? `<div class="notice small">La rete <b>${esc(info.publicNetworks.join(', '))}</b> è impostata come <b>Pubblica</b>: il telefono
       non riuscirà a collegarsi. Se è la rete di casa, impostala come <b>Privata</b> (Impostazioni › Rete e Internet).</div>` : '';
  const others = info.urls.length > 1
    ? `<details class="small"><summary>Non funziona? Prova un altro indirizzo</summary>${info.urls.slice(1).map((u) =>
        `<div class="qr">${qrSvg(u)}</div>`).join('')}</details>` : '';
  body.innerHTML = `<ol><li>Collega il telefono alla <b>stessa rete Wi-Fi</b> del PC.</li>
      <li>Apri la <b>fotocamera</b> e inquadra il codice, poi tocca il link.</li>
      <li>Nel browser del telefono scegli <i>Aggiungi a schermata Home</i> per averla come app.</li></ol>
    <div class="qr" role="img" aria-label="QR code per aprire la dashboard sul telefono">${qrSvg(info.urls[0])}</div>
    ${warn}${others}
    <p class="muted small">Il codice contiene una chiave segreta: non mostrarlo ad altri. Funziona solo con il PC acceso
      e la dashboard avviata. Per revocare l'accesso a tutti i telefoni esegui <b>Telefono-Disattiva.bat</b>.</p>`;
}

$('#phoneBtn').addEventListener('click', openPhoneDialog);
$('#phoneClose').addEventListener('click', () => $('#phoneDlg').close());

// Il pulsante compare solo sul PC (non quando la dashboard è già aperta dal telefono)
if (location.protocol.startsWith('http')) {
  phoneInfo().then((i) => { $('#phoneBtn').hidden = !!i.remote; }).catch(() => {});
}
