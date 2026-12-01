// Lettori delle fonti ufficiali. Ogni fonte ha un "parser" puro (testato senza rete) e un "import" che scarica.
// Solo dati pubblicati apertamente; richieste in sequenza con pausa; nessuna API privata.
import { unzipSync } from "fflate";
import type { Decision, Headnote } from "./types";

const UA = "Macalegge/0.1 (uso interno di uno studio legale)";
const PAUSE_MS = 400;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string, timeoutMs = 60_000): Promise<Response> {
  const r = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(timeoutMs) });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r;
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", laquo: "«", raquo: "»", deg: "°", sect: "§", euro: "€", ndash: "–", mdash: "—",
  agrave: "à", egrave: "è", eacute: "é", igrave: "ì", ograve: "ò", ugrave: "ù", Agrave: "À", Egrave: "È", Eacute: "É", Igrave: "Ì", Ograve: "Ò", Ugrave: "Ù",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“",
};
export function decodeEntities(s: string): string {
  return s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return code === 13 ? "\n" : String.fromCodePoint(code);
    }
    return ENTITIES[e] ?? ENTITIES[e.toLowerCase()] ?? m;
  });
}

const SMALL = new Set(["di", "del", "della", "dei", "delle", "per", "e", "la", "il", "lo", "in", "a"]);
const KEEP = new Set(["TAR", "CGA", "CGARS", "ASD", "SSD", "SRL", "SPA", "FIGC", "CONI"]);
/** "TAR TOSCANA - FIRENZE" -> "TAR Toscana - Firenze"; "SEZIONE TERZA" -> "Sezione terza" non serve: solo nomi propri. */
export function titleCase(s: string): string {
  return s.split(/(\s+|-)/).map((w, i) => {
    if (!/[A-Za-zÀ-ÿ]/.test(w)) return w;
    const up = w.toUpperCase();
    if (KEEP.has(up)) return up;
    const low = w.toLowerCase();
    if (i > 0 && SMALL.has(low)) return low;
    return low[0].toUpperCase() + low.slice(1);
  }).join("");
}

const itDate = (s?: string | null) => {
  const m = s?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
};

/** I file della Corte sono in Windows-1252, non in UTF-8 (verificato il 2026-11-29): si prova UTF-8 in modo rigoroso, poi Windows-1252. */
export function decodeText(bytes: Uint8Array): string {
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { text = new TextDecoder("windows-1252").decode(bytes); }
  return text.replace(/^\uFEFF/, "");
}

// ------------------------------------------------------------------ Corte costituzionale (open data, testo integrale)
export interface CorteRecord {
  numero_pronuncia: number | string; anno_pronuncia: number | string; tipologia_pronuncia?: string;
  data_deposito?: string; data_decisione?: string; epigrafe?: string; testo?: string; dispositivo?: string; ecli?: string;
}

export function mapCorte(r: CorteRecord): Decision {
  const year = Number(r.anno_pronuncia);
  const number = String(r.numero_pronuncia);
  const clean = (s?: string) => (s ? decodeEntities(s).replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").trim() : null);
  return {
    id: `corte_costituzionale:${year}:${number}`, court: "corte_costituzionale", seat: "Corte costituzionale", section: null,
    decision_type: r.tipologia_pronuncia === "O" ? "ordinanza" : "sentenza", number, year,
    published_on: itDate(r.data_deposito) ?? itDate(r.data_decisione), appeal_number: null,
    subject: clean(r.epigrafe), outcome: clean(r.dispositivo), full_text: clean(r.testo), ecli: r.ecli ?? null,
    source_url: `https://www.cortecostituzionale.it/scheda-pronuncia/${year}/${number}`,
    dataset: "dati.cortecostituzionale.it (CC BY-SA 3.0)",
  };
}

export interface MassimeRecord {
  numero_pronuncia: number | string; anno_pronuncia: number | string;
  massime?: { numero?: number | string; titolo?: string; testo?: string }[];
}

/** Massime per pronuncia: "corte_costituzionale:2025:1" -> [{ number, title, text }]. */
export function mapMassime(records: MassimeRecord[]): Map<string, Headnote[]> {
  const out = new Map<string, Headnote[]>();
  for (const r of records) {
    const notes = (r.massime ?? []).filter((m) => m.testo?.trim()).map((m) => ({
      number: String(m.numero ?? ""), title: decodeEntities(m.titolo ?? "").replace(/\s+/g, " ").trim(),
      text: decodeEntities(m.testo ?? "").replace(/\s+/g, " ").trim(),
    }));
    if (notes.length) out.set(`corte_costituzionale:${Number(r.anno_pronuncia)}:${String(r.numero_pronuncia)}`, notes);
  }
  return out;
}

/** Archivio ufficiale "dal 2001 ad oggi": uno zip che contiene uno zip JSON per anno; le massime sono in un archivio a parte
 * (si chiama "2001_2015" ma contiene anche gli anni successivi, verificato il 2026-11-29). */
const yearOf = (name: string) => Number(name.match(/_(\d{4})_json\.zip$/)?.[1]);
// si decomprimono solo gli anni chiesti: l'archivio intero non sta nella memoria di un server piccolo
const onlyYears = (years: number[]) => ({ filter: (f: { name: string }) => years.includes(yearOf(f.name)) });

export async function importCorte(years: number[]): Promise<Decision[]> {
  const url = "https://dati.cortecostituzionale.it/opendata/distribuzione/pronunce/P_json2001_oggi.zip";
  const outer = unzipSync(new Uint8Array(await (await get(url, 300_000)).arrayBuffer()), onlyYears(years));
  const out: Decision[] = [];
  for (const [name, bytes] of Object.entries(outer)) {
    const y = Number(name.match(/_(\d{4})_json\.zip$/)?.[1]);
    if (!years.includes(y)) continue;
    for (const [, json] of Object.entries(unzipSync(bytes))) {
      const data = JSON.parse(decodeText(json)) as { elenco_pronunce: CorteRecord[] };
      out.push(...data.elenco_pronunce.map(mapCorte));
    }
  }
  await sleep(PAUSE_MS);
  const mUrl = "https://dati.cortecostituzionale.it/opendata/distribuzione/massime/CC_M_2001_2015_json.zip";
  const mOuter = unzipSync(new Uint8Array(await (await get(mUrl, 300_000)).arrayBuffer()), onlyYears(years));
  const notes = new Map<string, Headnote[]>();
  for (const [name, bytes] of Object.entries(mOuter)) {
    const y = Number(name.match(/_(\d{4})_json\.zip$/)?.[1]);
    if (!years.includes(y)) continue;
    for (const [, json] of Object.entries(unzipSync(bytes))) {
      const data = JSON.parse(decodeText(json)) as Record<string, MassimeRecord[]>;
      for (const [k, v] of mapMassime(Object.values(data)[0] ?? [])) notes.set(k, v);
    }
  }
  for (const d of out) d.headnotes = notes.get(d.id) ?? [];
  return out;
}

// ------------------------------------------------------------------ Giustizia amministrativa (OpenGA, solo metadati)
export interface OpenGARow {
  TIPO_PROVVEDIMENTO?: string; NOME_SEDE?: string; NOME_SEZIONE?: string; NUMERO_PROVVEDIMENTO?: number | string;
  NUMERO_RICORSO?: number | string; DATA_PUBBLICAZIONE?: string; ESITO_PROVVEDIMENTO?: string; OGGETTO_RICORSO?: string; TIPO_RICORSO?: string;
}

/** 202600162 -> { number: "162", year: 2026 } (anno + progressivo su 5 cifre, come nei dataset). */
export function splitProvNumber(v: number | string | undefined): { number: string; year: number } | null {
  const s = String(v ?? "");
  const m = s.match(/^(\d{4})(\d{5})$/);
  return m ? { number: String(Number(m[2])), year: Number(m[1]) } : null;
}

export function mapOpenGA(row: OpenGARow, pkg: string): Decision | null {
  const n = splitProvNumber(row.NUMERO_PROVVEDIMENTO);
  if (!n) return null;
  const court = pkg.startsWith("cds") ? "consiglio_di_stato" : pkg.startsWith("cga") ? "cgars" : "tar";
  const ric = splitProvNumber(row.NUMERO_RICORSO);
  const seat = titleCase(row.NOME_SEDE ?? (court === "consiglio_di_stato" ? "Consiglio di Stato" : "TAR"));
  const section = row.NOME_SEZIONE ? titleCase(row.NOME_SEZIONE) : null;
  return {
    id: `${court}:${seat}:${n.year}:${n.number}`, court, seat, section,
    decision_type: (row.TIPO_PROVVEDIMENTO ?? "sentenza").toLowerCase(), number: n.number, year: n.year,
    published_on: row.DATA_PUBBLICAZIONE?.slice(0, 10) ?? null, appeal_number: ric ? `${ric.number}/${ric.year}` : null,
    subject: row.OGGETTO_RICORSO?.trim() || null,
    outcome: [row.ESITO_PROVVEDIMENTO, row.TIPO_RICORSO && `ricorso ${row.TIPO_RICORSO.toLowerCase()}`].filter(Boolean).join(" · ") || null,
    full_text: null, ecli: null,
    source_url: `https://openga.giustizia-amministrativa.it/dataset/${pkg}`,
    dataset: `OpenGA ${pkg} (CC BY 4.0)`,
  };
}

const OPENGA = "https://openga.giustizia-amministrativa.it/api/3/action";

/** Con `onRows` le decisioni si consegnano un tribunale e un anno alla volta (e non si accumulano in memoria). */
export async function importOpenGA(years: number[], onProgress?: (msg: string) => void,
  onRows?: (rows: Decision[]) => Promise<void>): Promise<Decision[]> {
  const pkgs = (await (await get(`${OPENGA}/package_search?q=name:*-sentenze&rows=200`)).json()) as {
    result: { results: { name: string; resources: { id: string; name: string; format: string }[] }[] };
  };
  const out: Decision[] = [];
  for (const p of pkgs.result.results.filter((x) => x.name.endsWith("-sentenze"))) {
    for (const y of years) {
      const res = p.resources.find((r) => r.format === "CSV" && r.name.endsWith(` - ${y}`));
      if (!res) continue;
      let offset = 0;
      const chunk: Decision[] = [];
      for (;;) {
        await sleep(PAUSE_MS);
        const page = (await (await get(`${OPENGA}/datastore_search?resource_id=${res.id}&limit=5000&offset=${offset}`)).json()) as {
          result: { records: OpenGARow[]; total: number };
        };
        chunk.push(...page.result.records.map((r) => mapOpenGA(r, p.name)).filter((d): d is Decision => !!d));
        offset += page.result.records.length;
        if (!page.result.records.length || offset >= page.result.total) break;
      }
      if (onRows) await onRows(chunk); else out.push(...chunk);
      onProgress?.(`${p.name} ${y}: ${offset}`);
    }
  }
  return out;
}

// ------------------------------------------------------------------ CONI, Collegio di Garanzia dello Sport (pagina ufficiale)
const MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

export function parseConiListing(html: string, year: number): Decision[] {
  const out: Decision[] = [];
  const re = /<a[^>]*href="([^"]*collegiodigaranzia\/[^"]+\.pdf)"[^>]*>([\s\S]*?)<\/a>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const href = m[1];
    const text = decodeEntities(m[2].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
    const num = text.match(/decisione\s*n[.,]*\s*(\d+)\s*[-/]\s*(\d{4})/i);
    if (!num) continue; // dispositivi cautelari e altri atti senza numero di decisione
    const date = text.match(/^(\d{1,2})\s+([a-zà]+)\s+(\d{4})/i);
    const mi = date ? MONTHS.indexOf(date[2].toLowerCase()) : -1;
    const rg = text.match(/R\.G\.\s*n\.\s*(\d+\s*[/-]\s*\d{2,4})/i)?.[1].replace(/\s/g, "") ?? null;
    // nel nome del file a volte ci sono le parti: "..._-_ASD_Gallico_Catona-FIGC.pdf"
    const parties = decodeURIComponent(href.split("/").pop() ?? "").replace(/\.pdf$/i, "").split(/_-_/).slice(2).join(" ").replace(/_/g, " ").trim();
    out.push({
      id: `coni_collegio_garanzia:${num[2]}:${num[1]}`, court: "coni_collegio_garanzia", seat: "Collegio di Garanzia dello Sport", section: null,
      decision_type: "decisione", number: num[1], year: Number(num[2]) || year,
      published_on: date && mi >= 0 ? `${date[3]}-${String(mi + 1).padStart(2, "0")}-${date[1].padStart(2, "0")}` : null,
      appeal_number: rg, subject: parties || null, outcome: null, full_text: null, ecli: null,
      source_url: new URL(href, "https://www.coni.it").toString(), dataset: "coni.it, pagina Giudizi",
    });
  }
  return out;
}

export async function importConi(years: number[]): Promise<Decision[]> {
  const out: Decision[] = [];
  const current = new Date().getFullYear();
  for (const y of years) {
    const url = y === current
      ? "https://www.coni.it/it/attivita-istituzionali/collegio-di-garanzia-dello-sport/giudizi.html"
      : `https://www.coni.it/it/attivita-istituzionali/collegio-di-garanzia-dello-sport/giudizi/giudizi-${y}.html`;
    await sleep(PAUSE_MS);
    out.push(...parseConiListing(await (await get(url)).text(), y));
  }
  return out;
}

/** FIGC: le decisioni sono caricate dal browser tramite un servizio interno del sito, non pubblicato come dato aperto.
 * Non lo usiamo: la fonte resta un link alla pagina ufficiale. */
export const FIGC_LINK = "https://www.figc.it/category/Corte-Federale-d%E2%80%99Appello";
