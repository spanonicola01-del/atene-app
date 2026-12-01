// Testo vigente dei codici nell'archivio, per la ricerca per argomento ("obblighi del locatore" -> art. 1575 c.c.).
// Fonti: Normattiva Open Data (CC BY 4.0), collezione ufficiale "Codici" (un solo file) per i codici; la Costituzione
// articolo per articolo (non è nella collezione); il GDPR da Cellar, l'archivio dell'Ufficio delle pubblicazioni UE
// (riuso consentito, decisione 2011/833/UE).
import { unzipSync } from "fflate";
import { decodeEntities, decodeText } from "../caselaw/sources";

import { CODE_LABELS, type CodeKey } from "./code-labels";
export { CODE_KEYS, CODE_LABELS, emptyCounts, type CodeKey } from "./code-labels";

export interface LawArticle {
  id: string;           // "cc:1571", "cpc:183bis", "cost:41"
  code: CodeKey;
  article: string;      // "1571", "42bis"
  heading: string | null; // rubrica: "Nozione"
  path: string | null;  // "Libro quarto › Titolo III › Capo VI"
  text: string;
  url: string;          // link permanente Normattiva (o EUR-Lex) all'articolo
  nir_id: string;       // stesso id dei testi letti al momento da Normattiva/EUR-Lex (per non citare due volte lo stesso articolo)
  vigenza: string | null;
}

/** Atti nella collezione "Codici": cartella del file e dove stanno gli articoli: in un allegato (tipoNir, che è
 *  anche il numero di allegato nell'URN) oppure nel corpo dell'atto ("articolato"). */
interface CodeDef { key: Exclude<CodeKey, "cost" | "gdpr">; folder: string; part: string | "articolato" }
export const CODE_DEFS: CodeDef[] = [
  { key: "preleggi", folder: "REGIO DECRETO_19420316_262/", part: "1" },
  { key: "cc", folder: "REGIO DECRETO_19420316_262/", part: "2" },
  { key: "cpc", folder: "REGIO DECRETO_19401028_1443/", part: "1" },
  { key: "cp", folder: "REGIO DECRETO_19301019_1398/", part: "1" },
  { key: "cpp", folder: "DECRETO DEL PRESIDENTE DELLA REPUBBLICA_19880922_447/", part: "articolato" },
  { key: "cpa", folder: "DECRETO LEGISLATIVO_20100702_104/", part: "2" },
  { key: "contratti", folder: "DECRETO LEGISLATIVO_20230331_36/", part: "articolato" },
  { key: "consumo", folder: "DECRETO LEGISLATIVO_20050906_206/", part: "articolato" },
  { key: "privacy", folder: "DECRETO LEGISLATIVO_20030630_196/", part: "articolato" },
];

const COST_URN = "urn:nir:stato:costituzione:1947-12-27";
const N2LS = "https://www.normattiva.it/uri-res/N2Ls?";

/** "art. 42 bis" -> "42bis" (come nei riferimenti scritti nelle domande). */
export const articleKey = (s: string) => s.toLowerCase().replace(/^.*art\.?\s*/, "").replace(/[\s.-]/g, "");
/** "42bis" -> "42-bis" per le etichette. */
export const articleLabel = (a: string) => a.replace(/^(\d+)([a-z]+)(\d*)$/, (_, n, s, k) => `${n}-${s}${k ? `.${k}` : ""}`);

/** Testo dell'articolo senza intestazione ("Art. N." e rubrica), senza i segni (( )) delle modifiche
 *  e senza le note redazionali in coda ("AGGIORNAMENTO (n)", dopo una riga di trattini). */
export function cleanArticle(raw: string): string {
  let lines = raw.replace(/\(\(|\)\)/g, "").split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim());
  const notes = lines.findIndex((l) => /^-{5,}$/.test(l));
  if (notes >= 0) lines = lines.slice(0, notes);
  // intestazione "Art. 5." / "Articolo 5" su una riga da sola; prima ci può essere la formula di emanazione dell'atto
  const head = lines.findIndex((l) => /^(Art\.|Articolo)\s*\d+([\s/.-]*[a-z0-9]+)*\.?$/i.test(l));
  if (head >= 0) {
    lines = lines.slice(head + 1);
    const first = lines.findIndex(Boolean);
    if (first >= 0 && /^\(.*\)\.?$/.test(lines[first])) lines.splice(first, 1);
  }
  return lines.filter(Boolean).join("\n");
}
/** Abrogato, oppure solo una nota che rimanda altrove ("Il D.Lgs. … ha disposto … che il presente articolo è sostituito …"). */
const isRepealed = (text: string) => text.split("\n").slice(0, 2).some((l) => /^(articolo\s+)?abrogat[oa]\b/i.test(l.trim()))
  || (text.length < 600 && /ha disposto[\s\S]*(il presente articolo|la presente disposizione)[\s\S]*(sostituit|abrogat|trasferit)/i.test(text));

interface Node { nomeNir?: string | null; numNir?: string | null; rubricaNir?: string | null; testo?: string | null; tipoNir?: string | null; elementi?: Node[] | null }

/** "-*-*LIBRO PRIMO*DELLE PERSONE*TITOLO I*DELLE PERSONE FISICHE*": "-" = come il gruppo precedente a quel livello. */
function nextLevels(prev: string[], marker: string): string[] {
  const parts = marker.split("*");
  if (parts.at(-1) === "") parts.pop();
  const out: string[] = [];
  parts.forEach((p, i) => { out[i] = p === "-" ? prev[i] ?? "" : p; });
  return out;
}
/** "TITOLO III-BIS" -> "Titolo III-bis", "LIBRO QUARTO" -> "Libro quarto". */
const tidy = (s: string) => s.split(/\s+/).map((w, i) => {
  const [base, suffix] = w.split("-");
  if (i > 0 && /^[IVXLC]+$/.test(base)) return suffix ? `${base}-${suffix.toLowerCase()}` : base;
  const low = w.toLowerCase();
  return i === 0 ? low.charAt(0).toUpperCase() + low.slice(1) : low;
}).join(" ");
/** Solo le etichette dei livelli (Libro, Titolo, Capo, Sezione), non i loro titoli lunghi. */
const pathOf = (levels: string[]) =>
  levels.filter((l) => /^(LIBRO|TITOLO|CAPO|SEZIONE|PARTE)\b/i.test(l.trim())).map((l) => tidy(l.trim())).join(" › ") || null;

interface CodeFile { metadati?: { urn?: string }; annessi?: Node; articolato?: Node }

/** Articoli di un codice dal file JSON della collezione "Codici". Gli articoli abrogati si scartano. */
export function parseCodeJson(json: unknown, def: CodeDef, vigenza: string | null): LawArticle[] {
  const doc = json as CodeFile;
  const base = doc.metadati?.urn?.trim();
  if (!base) throw new Error(`${CODE_LABELS[def.key].name}: URN dell'atto assente nel file`);
  const inBody = def.part === "articolato";
  const out: LawArticle[] = [];
  let levels: string[] = [];
  const walk = (n: Node) => {
    for (const e of n.elementi ?? []) {
      if (e.testo) {
        const raw = inBody ? (e.nomeNir === "articolo" && e.tipoNir === "0" ? e.numNir : null)
          : (e.tipoNir === def.part && e.numNir?.includes("-art.") ? e.numNir.split("-art.")[1] : null);
        const article = raw ? articleKey(raw) : "";
        if (article && /^\d/.test(article)) {
          const heading = e.rubricaNir?.replace(/^\(|\)\.?$|\.$/g, "").trim() || null;
          let text = cleanArticle(e.testo);
          // a volte la rubrica è scritta senza parentesi come prima riga del testo
          if (heading && text.split("\n")[0].replace(/\.$/, "").trim() === heading) text = text.split("\n").slice(1).join("\n");
          if (text && !isRepealed(text)) {
            const urn = `${base}${inBody ? "" : `:${def.part}`}~art${article}`;
            out.push({ id: `${def.key}:${article}`, code: def.key, article, heading,
              path: pathOf(levels), text, url: N2LS + urn, nir_id: `it:${urn}`, vigenza });
          }
        }
      } else if (e.numNir && e.numNir.includes("*")) {
        levels = nextLevels(levels, e.numNir.replace(/^[^*]*?(?=(-\*|[A-Z]))/, ""));
      }
      walk(e);
    }
  };
  if (inBody) { if (doc.articolato) walk(doc.articolato); }
  else if (doc.annessi) walk(doc.annessi);
  // stesso articolo due volte (versioni nel file): vale l'ultima
  return [...new Map(out.map((a) => [a.id, a])).values()];
}

const UA = "Macalegge/0.1 (uso interno di uno studio legale)";
const API = "https://api.normattiva.it/t/normattiva.api/bff-opendata/v1/api/v1";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Codici della collezione "Codici" di Normattiva, testo vigente (~9 MB compressa). */
export async function importCodes(): Promise<LawArticle[]> {
  const url = `${API}/collections/download/collection-preconfezionata?nome=Codici&formato=JSON&formatoRichiesta=V`;
  let r: Response | null = null;
  for (let i = 0; i < 3 && !r?.ok; i++) {
    if (i) await sleep(3000 * i);
    try { r = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(300_000) }); } catch (e) { if (i === 2) throw e; }
  }
  if (!r?.ok) throw new Error(`Normattiva, collezione Codici: HTTP ${r?.status ?? "nessuna risposta"}`);
  const folders = new Set(CODE_DEFS.map((d) => d.folder));
  const files = unzipSync(new Uint8Array(await r.arrayBuffer()), { filter: (f) => [...folders].some((x) => f.name.startsWith(x)) && f.name.endsWith(".json") });
  const out: LawArticle[] = [];
  for (const def of CODE_DEFS) {
    const name = Object.keys(files).find((f) => f.startsWith(def.folder));
    if (!name) throw new Error(`${CODE_LABELS[def.key].name}: non presente nella collezione Codici`);
    const d = name.match(/VIGENZA_(\d{4})-(\d{2})-(\d{2})/);
    out.push(...parseCodeJson(JSON.parse(decodeText(files[name])), def, d ? `testo vigente al ${d[3]}/${d[2]}/${d[1]}` : null));
  }
  return out;
}

/** Costituzione, articoli 1-139 (le disposizioni transitorie e finali restano consultabili su Normattiva). */
/** Una richiesta a Normattiva con nuovi tentativi sugli errori momentanei (5xx, rete), con attese crescenti. */
async function postWithRetry(url: string, body: unknown, tries = 4): Promise<Response> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "user-agent": UA },
        body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
      if (r.ok || r.status < 500) return r;
      last = new Error(`HTTP ${r.status}`);
    } catch (e) { last = e; }
    await sleep(1000 * 2 ** i);
  }
  throw last instanceof Error ? last : new Error(String(last));
}

/** Costituzione, articoli 1-139 (le disposizioni transitorie e finali restano consultabili su Normattiva).
 *  Un articolo che non arriva nemmeno dopo i nuovi tentativi si salta (`missing`), senza perdere gli altri. */
export async function importCostituzione(htmlToPlain: (h: string) => string, articles = 139,
  progress?: (n: number) => void): Promise<{ rows: LawArticle[]; missing: number[] }> {
  const out: LawArticle[] = [];
  const missing: number[] = [];
  for (let n = 1; n <= articles; n++) {
    const urn = `${COST_URN}~art${n}`;
    let a: { articoloHtml?: string; articoloDataInizioVigenza?: string } | undefined;
    try {
      const r = await postWithRetry(`${API}/atto/dettaglio-atto-urn`, { urn });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      a = ((await r.json()) as { data?: { atto?: typeof a } }).data?.atto;
    } catch { missing.push(n); await sleep(3000); continue; } // dopo un rifiuto si rallenta ancora
    const text = cleanArticle(htmlToPlain(a?.articoloHtml ?? ""));
    const v = a?.articoloDataInizioVigenza;
    if (text && !isRepealed(text)) out.push({ id: `cost:${n}`, code: "cost", article: String(n), heading: null, path: null, text,
      url: N2LS + urn, nir_id: `it:${urn}`, vigenza: v && /^\d{8}$/.test(v) ? `in vigore dal ${v.slice(6, 8)}/${v.slice(4, 6)}/${v.slice(0, 4)}` : null });
    if (n % 10 === 0) progress?.(n);
    await sleep(800); // con calma: richieste troppo fitte da un server vengono rifiutate
  }
  return { rows: out, missing };
}

// ------------------------------------------------------------------ GDPR (regolamento UE 2016/679) da Cellar
const GDPR_CELEX = "32016R0679";

/** Articoli del GDPR dal documento XHTML ufficiale (Gazzetta ufficiale UE): <div class="eli-subdivision" id="art_N">. */
export function parseGdprXhtml(html: string): LawArticle[] {
  const out: LawArticle[] = [];
  const plain = (h: string) => decodeEntities(h
    .replace(/<\/p>\s*<\/td>\s*<td[^>]*>\s*<p[^>]*>/gi, " ")     // "a)" e il suo testo sulla stessa riga
    .replace(/<(br|\/p|\/tr|\/div)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " "))
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
  let chapter: string | null = null;
  const parts = html.split(/(?=<div class="eli-subdivision" id="art_\d+"|<div id="cpt_[IVXL]+")/);
  for (const part of parts) {
    const cpt = part.match(/^<div id="cpt_([IVXL]+)"/);
    if (cpt) { chapter = `Capo ${cpt[1]}`; continue; }
    const m = part.match(/^<div class="eli-subdivision" id="art_(\d+)">/);
    if (!m) continue;
    const heading = plain(part.match(/class="oj-sti-art"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? "") || null;
    const body = part.replace(/<p[^>]*class="oj-ti-art"[\s\S]*?<\/p>/, "").replace(/<p[^>]*class="oj-sti-art"[\s\S]*?<\/p>/, "");
    const text = plain(body);
    if (!text) continue;
    out.push({ id: `gdpr:${m[1]}`, code: "gdpr", article: m[1], heading, path: chapter, text,
      url: `https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:${GDPR_CELEX}#art_${m[1]}`,
      nir_id: `eu:${GDPR_CELEX}:${m[1]}`, vigenza: "testo pubblicato nella Gazzetta ufficiale UE L 119 del 4/5/2016" });
  }
  return out;
}

/** Il documento italiano si chiede a Cellar per CELEX; risponde con un reindirizzamento alla manifestazione XHTML. */
export async function importGdpr(): Promise<LawArticle[]> {
  const head = { "user-agent": UA, accept: "application/xhtml+xml", "accept-language": "ita" };
  const first = await fetch(`https://publications.europa.eu/resource/celex/${GDPR_CELEX}`, { headers: head, redirect: "manual", signal: AbortSignal.timeout(60_000) });
  const where = first.headers.get("location");
  const r = where ? await fetch(where.replace(/^http:/, "https:"), { headers: head, signal: AbortSignal.timeout(120_000) }) : first;
  if (!r.ok) throw new Error(`GDPR (Cellar): HTTP ${r.status}`);
  const rows = parseGdprXhtml(await r.text());
  if (rows.length < 90) throw new Error(`GDPR: letti solo ${rows.length} articoli su 99`);
  return rows;
}
