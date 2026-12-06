/* Controllo remoto con Chrome Remote Desktop: stato del servizio e collegamento */
'use strict';

async function loadRemote() {
  const body = $('#crdBody'), status = $('#crdStatus');
  if (!location.protocol.startsWith('http')) { body.textContent = 'Avvia la dashboard con Avvia-Dashboard.bat.'; return; }
  let r;
  try { r = await (await fetch('/api/remote', { cache: 'no-store' })).json(); }
  catch { body.textContent = 'Server della dashboard non raggiungibile.'; return; }

  const url = /^https:\/\/remotedesktop\.google\.com\//.test(r.url) ? r.url : 'https://remotedesktop.google.com/access';
  const [cls, label] = !r.installed ? ['none', 'Non installato'] : r.running ? ['ok', 'Attivo'] : ['off', 'Servizio fermo'];
  status.innerHTML = `<span class="status-dot ${cls}" aria-hidden="true"></span>${label}`;

  if (r.local) {
    body.innerHTML = !r.installed
      ? `<p>Vedi lo schermo del PC e usalo dal telefono, ovunque tu sia.</p>
         <p>Per attivarlo esegui <b>RemoteDesktop-Configura.bat</b> e segui i passaggi (nome del PC e PIN).</p>`
      : `<p>${r.running ? 'Il PC può essere controllato a distanza' : 'Il servizio è installato ma fermo: riavvia il PC o riesegui <b>RemoteDesktop-Configura.bat</b>'}.</p>
         <p class="small">Dal telefono: app <b>Chrome Remote Desktop</b> (stesso account Google) oppure il pulsante
         "Controlla il PC" che compare qui quando apri la dashboard dal telefono.</p>
         <a class="link-btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Gestisci accesso remoto</a>`;
  } else {
    body.innerHTML = r.running
      ? `<p class="small">Vedi lo schermo del PC e usalo con il dito. Ti serve il PIN scelto in configurazione.</p>
         <a class="btn-primary" href="${esc(url)}" target="_blank" rel="noopener noreferrer">🖥️ Controlla il PC</a>`
      : `<p class="small">Il controllo remoto non è attivo su questo PC. Configuralo dal PC con <b>RemoteDesktop-Configura.bat</b>.</p>`;
  }
}

loadRemote();
setInterval(loadRemote, 60 * 1000);
