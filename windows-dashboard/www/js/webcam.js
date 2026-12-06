/* Webcam e microfono dal vivo (HLS). Avvio solo su richiesta, stop automatico dopo 5 minuti. */
'use strict';

const camVideo = $('#camVideo');
let camState = null, camTimer = null, camWatching = false;
const canHls = !!camVideo.canPlayType('application/vnd.apple.mpegurl');
const isPC = location.hostname === 'localhost';

async function camApi(path, method = 'GET') {
  const r = await fetch(path, { method, cache: 'no-store' });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

function fmtLeft(s) { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

function renderCam() {
  const st = camState;
  const body = $('#camBody'), status = $('#camStatus');
  if (!st) return;
  if (!st.enabled) {
    $('#camCard').hidden = !isPC;   // sul telefono il riquadro non compare se la funzione è spenta
    status.textContent = 'Spenta';
    body.innerHTML = 'Per vedere e ascoltare il PC dal telefono esegui <b>Webcam-Configura.bat</b>.';
    $('#camPlayer').hidden = true; $('#camBanner').hidden = true;
    return;
  }
  status.innerHTML = st.running ? '<span class="rec" aria-hidden="true"></span>In diretta' : 'Pronta';

  // Avviso ben visibile sul PC mentre la ripresa è in corso
  const banner = $('#camBanner');
  banner.hidden = !(isPC && st.running);
  if (isPC && st.running) {
    banner.innerHTML = `<span><span class="rec" aria-hidden="true"></span>${st.audio ? 'Webcam e microfono' : 'Webcam'} in uso da remoto
      (${esc(st.by || '')}) · ancora ${fmtLeft(st.remaining)}</span><button type="button" id="camBannerStop">Ferma</button>`;
    $('#camBannerStop').onclick = stopCam;
  }

  if (camWatching && st.running) {
    $('#camLeft').textContent = `Si ferma tra ${fmtLeft(st.remaining)}`;
    return;
  }
  $('#camPlayer').hidden = true;
  body.innerHTML = !canHls
    ? 'Questo browser non riproduce il video dal vivo: apri la dashboard dal telefono (Safari su iPhone, Chrome su Android).'
    : `<p class="small">Vedi${st.audio ? ' e ascolti' : ''} la stanza dal vivo per massimo 5 minuti. Sul PC si accende la lucina e compare un avviso.</p>
       <div class="cam-start"><select id="camQ" aria-label="Qualità">
         <option value="bassa">Qualità bassa (meno dati)</option><option value="media" selected>Qualità media</option><option value="alta">Qualità alta</option>
       </select><button type="button" class="btn-primary" id="camGo">▶ Guarda</button></div>`;
  if (canHls) $('#camGo').onclick = startCam;
}

async function pollCam() {
  clearTimeout(camTimer);
  if (!location.protocol.startsWith('http')) { $('#camBody').textContent = 'Avvia la dashboard con Avvia-Dashboard.bat.'; return; }
  try { camState = await camApi('/api/webcam'); } catch { camState = null; }
  if (camWatching && camState && !camState.running) endWatching('Ripresa terminata.');
  renderCam();
  camTimer = setTimeout(pollCam, camState?.running ? 2000 : 15000);
}

async function startCam() {
  const q = $('#camQ').value;
  $('#camBody').innerHTML = '<span class="muted">Avvio della webcam… (qualche secondo)</span>';
  try {
    let st = await camApi('/api/webcam/start?q=' + encodeURIComponent(q), 'POST');
    for (let i = 0; i < 20 && st.running && !st.ready; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      st = await camApi('/api/webcam');
    }
    if (!st.ready) throw new Error('non pronta');
    camState = st; camWatching = true;
    camVideo.muted = true;
    camVideo.src = st.url;
    $('#camBody').innerHTML = '';
    $('#camPlayer').hidden = false;
    $('#camAudio').hidden = !st.audio;
    $('#camAudio').textContent = '🔊 Attiva audio';
    camVideo.play().catch(() => {});
  } catch {
    $('#camBody').innerHTML = '<div class="notice small">La webcam non è partita. Controlla che non sia usata da un\'altra app e che in Windows sia consentito l\'accesso alla fotocamera e al microfono per le app desktop.</div>';
    camApi('/api/webcam/stop', 'POST').catch(() => {});
    return;
  }
  pollCam();
}

function endWatching(msg) {
  camWatching = false;
  camVideo.pause(); camVideo.removeAttribute('src'); camVideo.load();
  $('#camPlayer').hidden = true;
  if (msg) $('#camBody').textContent = msg;
}

async function stopCam() {
  endWatching();
  try { camState = await camApi('/api/webcam/stop', 'POST'); } catch { /* ignora */ }
  renderCam();
}

$('#camStop').addEventListener('click', stopCam);
$('#camAudio').addEventListener('click', () => {
  camVideo.muted = !camVideo.muted;
  $('#camAudio').textContent = camVideo.muted ? '🔊 Attiva audio' : '🔇 Togli audio';
  camVideo.play().catch(() => {});
});
pollCam();
