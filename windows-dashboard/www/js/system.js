/* Monitor di sistema: interroga /api/stats del server locale (server.ps1) */
'use strict';

const HISTORY = 60; // campioni (2 s l'uno = 2 minuti)
const hist = { t: [], cpu: [], mem: [], down: [], up: [] };
let lastStats = null;

function fmtUptime(sec) {
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  return (d ? d + ' g ' : '') + h + ' h ' + m + ' min';
}

function drawSparks() {
  if (hist.t.length < 2) return;
  lineChart($('#cpuSpark'), { series: [{ name: 'CPU', color: 'var(--series-1)', values: hist.cpu }], times: hist.t, max: 100, fmt: (v) => v + '%' });
  lineChart($('#memSpark'), { series: [{ name: 'RAM', color: 'var(--series-1)', values: hist.mem }], times: hist.t, max: 100, fmt: (v) => v + '%' });
  lineChart($('#netSpark'), {
    series: [
      { name: 'Download', color: 'var(--series-1)', values: hist.down },
      { name: 'Upload', color: 'var(--series-2)', values: hist.up },
    ], times: hist.t, fmt: fmtRate,
  });
}

function renderStats(s) {
  $('#sysInfo').textContent = `${s.computer} · ${s.os.replace('Microsoft ', '')} · ${s.cpuName} (${s.cores} thread)`;
  if (s.user && !store.get('userName', '')) { store.set('userName', s.user); tick(); }

  $('#cpuVal').textContent = s.cpu + '%';
  $('#memVal').textContent = s.memory.percent + '%';
  $('#memSub').textContent = `${nf(1).format(s.memory.usedGB)} / ${nf(1).format(s.memory.totalGB)} GB`;
  $('#netDown').textContent = fmtRate(s.network.downKBs);
  $('#netUp').textContent = fmtRate(s.network.upKBs);
  $('#uptime').textContent = fmtUptime(s.uptimeSec);
  $('#battery').textContent = s.battery ? `Batteria ${s.battery.percent}%${s.battery.charging ? ' · in carica' : ''}` : '';

  $('#disks').innerHTML = s.disks.map((d) => {
    const cls = d.percent >= 90 ? 'crit' : d.percent >= 75 ? 'warn' : '';
    const flag = d.percent >= 90 ? ' ⚠ quasi pieno' : d.percent >= 75 ? ' ⚠' : '';
    return `<div class="disk"><div class="top"><span><b>${esc(d.drive)}</b> ${esc(d.label || '')}</span>
      <span class="muted">${d.freeGB} GB liberi su ${d.totalGB} GB${flag}</span></div>
      <div class="bar" role="meter" aria-valuenow="${d.percent}" aria-valuemin="0" aria-valuemax="100" aria-label="Spazio usato ${esc(d.drive)}">
      <div class="${cls}" style="width:${d.percent}%"></div></div></div>`;
  }).join('');

  $('#procs').innerHTML = s.processes.map((p) =>
    `<tr title="PID ${p.pid}"><td>${esc(p.name)}</td><td class="num">${nf(1).format(p.cpu)}%</td><td class="num">${fmtNum(p.memMB)} MB</td></tr>`).join('');

  hist.t.push(new Date(s.time)); hist.cpu.push(s.cpu); hist.mem.push(s.memory.percent);
  hist.down.push(s.network.downKBs); hist.up.push(s.network.upKBs);
  Object.values(hist).forEach((a) => { if (a.length > HISTORY) a.shift(); });
  drawSparks();
}

async function pollStats() {
  try {
    const r = await fetch('/api/stats', { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    lastStats = await r.json();
    $('#sysOffline').hidden = true;
    $('#sysBody').hidden = false;
    renderStats(lastStats);
  } catch {
    $('#sysOffline').hidden = false;
    $('#sysBody').hidden = true;
  }
}

if (location.protocol.startsWith('http')) {
  pollStats();
  setInterval(pollStats, 2000);
} else {
  // Aperta come file: il server locale non è attivo
  $('#sysOffline').hidden = false;
  $('#sysBody').hidden = true;
}
window.addEventListener('resize', drawSparks);
