/* Dashboard dati: importa CSV/Excel, calcola KPI, grafico a barre e tabella */
'use strict';

let dataset = store.get('dataset', null); // { name, cols: [], rows: [[]] }

/* ---------- Parsing ---------- */
function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/, 1)[0];
  const delim = [';', '\t', ','].reduce((best, d) => (firstLine.split(d).length > firstLine.split(best).length ? d : best), ',');
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

/* Numeri sia in formato italiano (1.234,56) sia inglese (1,234.56); ignora € e % */
function toNum(v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').trim().replace(/[€$%\s]/g, '');
  if (!s) return NaN;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) || /^-?\d+,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  return /^-?\d*\.?\d+(e-?\d+)?$/i.test(s) ? parseFloat(s) : NaN;
}

function loadXLSX() {
  if (window.XLSX) return Promise.resolve();
  return new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
    s.onload = ok;
    s.onerror = () => ko(new Error('Impossibile caricare il lettore Excel (serve internet). Salva il file come CSV e riprova.'));
    document.head.appendChild(s);
  });
}

async function readFile(file) {
  if (file.size > 20 * 1024 * 1024) throw new Error('File troppo grande (max 20 MB).');
  let rows;
  if (/\.xlsx?$/i.test(file.name)) {
    await loadXLSX();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
  } else {
    rows = parseCSV(await file.text());
  }
  if (rows.length < 2) throw new Error('Il file non contiene dati (servono intestazione + almeno una riga).');
  const cols = rows[0].map((c, i) => String(c).trim() || 'Colonna ' + (i + 1));
  const body = rows.slice(1).map((r) => cols.map((_, i) => (r[i] ?? '')));
  return { name: file.name, cols, rows: body };
}

/* ---------- Rendering ---------- */
function numericCols(ds) {
  return ds.cols.map((c, i) => i).filter((i) => {
    const vals = ds.rows.map((r) => r[i]).filter((v) => String(v).trim() !== '');
    return vals.length && vals.filter((v) => !isNaN(toNum(v))).length / vals.length >= 0.8;
  });
}

function setupSelectors() {
  const nums = numericCols(dataset);
  const texts = dataset.cols.map((_, i) => i).filter((i) => !nums.includes(i));
  const opt = (i) => `<option value="${i}">${esc(dataset.cols[i])}</option>`;
  $('#labelCol').innerHTML = (texts.length ? texts : dataset.cols.map((_, i) => i)).map(opt).join('');
  $('#valueCol').innerHTML = nums.length ? nums.map(opt).join('') : '<option value="-1">(nessuna colonna numerica)</option>';
  const saved = store.get('dataSel', null);
  if (saved && saved.name === dataset.name) {
    if ($(`#labelCol option[value="${saved.label}"]`)) $('#labelCol').value = saved.label;
    if ($(`#valueCol option[value="${saved.value}"]`)) $('#valueCol').value = saved.value;
    $('#aggFn').value = saved.agg;
  }
  if (!nums.length) $('#aggFn').value = 'count';
}

function aggregate() {
  const li = +$('#labelCol').value, vi = +$('#valueCol').value, fn = $('#aggFn').value;
  const groups = new Map();
  for (const r of dataset.rows) {
    const k = String(r[li] ?? '').trim() || '(vuoto)';
    const v = vi >= 0 ? toNum(r[vi]) : NaN;
    const g = groups.get(k) || { sum: 0, n: 0, count: 0 };
    g.count++;
    if (!isNaN(v)) { g.sum += v; g.n++; }
    groups.set(k, g);
  }
  return [...groups].map(([k, g]) => ({ k, v: fn === 'count' ? g.count : fn === 'avg' ? (g.n ? g.sum / g.n : 0) : g.sum }))
    .sort((a, b) => b.v - a.v);
}

function renderKPIs() {
  const vi = +$('#valueCol').value;
  const vals = vi >= 0 ? dataset.rows.map((r) => toNum(r[vi])).filter((v) => !isNaN(v)) : [];
  const sum = vals.reduce((a, b) => a + b, 0);
  const k = [
    ['Righe', fmtNum(dataset.rows.length)],
    ['Totale', vals.length ? fmtNum(sum, 2) : '–'],
    ['Media', vals.length ? fmtNum(sum / vals.length, 2) : '–'],
    ['Minimo', vals.length ? fmtNum(Math.min(...vals), 2) : '–'],
    ['Massimo', vals.length ? fmtNum(Math.max(...vals), 2) : '–'],
  ];
  $('#kpis').innerHTML = k.map(([l, v]) => `<div class="kpi"><div class="muted small">${l}</div><div class="v">${v}</div></div>`).join('');
}

/* Barre orizzontali, una serie: un solo colore, etichette in testo, max 15 categorie + "Altro" */
function renderChart() {
  let items = aggregate();
  const fn = $('#aggFn').value;
  if (items.length > 15) {
    const rest = items.slice(14);
    const v = fn === 'avg' ? rest.reduce((a, b) => a + b.v, 0) / rest.length : rest.reduce((a, b) => a + b.v, 0);
    items = items.slice(0, 14).concat({ k: `Altro (${rest.length})`, v });
  }
  const box = $('#chart');
  const W = box.clientWidth || 600, rowH = 26, labelW = Math.min(180, W * 0.3), valW = 90;
  const H = items.length * rowH;
  const max = Math.max(0, ...items.map((d) => d.v)) || 1;
  const plotW = W - labelW - valW;
  const fnName = { sum: 'Somma', avg: 'Media', count: 'Conteggio' }[fn];
  const valName = fn === 'count' ? 'righe' : $('#valueCol').selectedOptions[0]?.textContent || '';
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(fnName + ' ' + valName + ' per ' + $('#labelCol').selectedOptions[0].textContent)}">
    ${items.map((d, i) => {
      const w = Math.max(0, (d.v / max) * plotW), y = i * rowH;
      const label = d.k.length > 26 ? d.k.slice(0, 25) + '…' : d.k;
      return `<g class="b" data-i="${i}">
        <rect x="0" y="${y}" width="${W}" height="${rowH}" fill="transparent"/>
        <text x="${labelW - 8}" y="${y + rowH / 2 + 4}" text-anchor="end" font-size="12" fill="var(--text-primary)">${esc(label)}</text>
        <path d="M${labelW},${y + 5} h${Math.max(0, w - 4)} q4,0 4,4 v${rowH - 18} q0,4 -4,4 h-${Math.max(0, w - 4)} z" fill="var(--series-1)"/>
        <text x="${labelW + w + 6}" y="${y + rowH / 2 + 4}" font-size="12" fill="var(--text-secondary)">${fmtNum(d.v, 2)}</text></g>`;
    }).join('')}</svg>`;
  box.querySelectorAll('.b').forEach((g) => {
    const d = items[+g.dataset.i];
    g.addEventListener('mousemove', (e) => tip.show(`<div class="muted">${esc(d.k)}</div><div>${fnName} ${esc(valName)} <b>${fmtNum(d.v, 2)}</b></div>`, e.clientX, e.clientY));
    g.addEventListener('mouseleave', () => tip.hide());
  });
}

function renderTable() {
  const head = '<thead><tr>' + dataset.cols.map((c) => `<th>${esc(c)}</th>`).join('') + '</tr></thead>';
  const rows = dataset.rows.slice(0, 200).map((r) => '<tr>' + r.map((v) => `<td>${esc(v)}</td>`).join('') + '</tr>').join('');
  const more = dataset.rows.length > 200 ? `<tfoot><tr><td colspan="${dataset.cols.length}" class="muted">… altre ${dataset.rows.length - 200} righe</td></tr></tfoot>` : '';
  $('#dataTable').innerHTML = head + '<tbody>' + rows + '</tbody>' + more;
}

function renderData() {
  const has = !!dataset;
  $('#dataBody').hidden = !has;
  $('#dataName').textContent = has ? `${dataset.name} · ${dataset.rows.length} righe` : '';
  if (!has) return;
  renderKPIs();
  renderChart();
  store.set('dataSel', { name: dataset.name, label: $('#labelCol').value, value: $('#valueCol').value, agg: $('#aggFn').value });
}

async function handleFile(file) {
  if (!file) return;
  try {
    dataset = await readFile(file);
    if (!store.set('dataset', dataset)) console.warn('Dataset troppo grande per essere ricordato tra le sessioni.');
    setupSelectors();
    renderTable();
    renderData();
  } catch (e) { alert(e.message); }
}

/* ---------- Eventi ---------- */
const drop = $('#drop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => handleFile(e.dataTransfer.files[0]));
$('#fileInput').addEventListener('change', (e) => handleFile(e.target.files[0]));
['#labelCol', '#valueCol', '#aggFn'].forEach((s) => $(s).addEventListener('change', renderData));
$('#dataClear').addEventListener('click', () => {
  dataset = null; localStorage.removeItem('dash.dataset'); $('#fileInput').value = ''; renderData();
});
window.addEventListener('resize', () => dataset && !$('#dataBody').hidden && renderChart());

if (dataset) { setupSelectors(); renderTable(); renderData(); }
