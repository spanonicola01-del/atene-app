// Testo vigente dei codici nell'archivio, per la ricerca per argomento ("obblighi del locatore" -> art. 1575 c.c.).
// Fonte: Normattiva Open Data (CC BY 4.0). Codice civile, preleggi e codice di procedura civile dalla collezione
// ufficiale "Codici" (un solo file); la Costituzione articolo per articolo (non è nella collezione).
import { unzipSync } from "fflate";
import { decodeText } from "../caselaw/sources";
import { urnNir, type ItKind } from "./refs";

export type CodeKey = "cost" | "preleggi" | "cc" | "cpc";
export interface LawArticle {
  id: string;           // "cc:1571", "cpc:183bis", "cost:41"
  code: CodeKey;
  article: string;      // "1571", "42bis"
  heading: string | null; // rubrica: "Nozione"
  path: string | null;  // "Libro quarto › Titolo III › Capo VI"
  text: string;
  url: string;          // link permanente Normattiva all'articolo
  nir_id: string;       // stesso id dei testi letti da Normattiva al momento (per non citare due volte lo stesso articolo)
  vigenza: string | null;
}

interface CodeDef { key: CodeKey; name: string; short: string; kind: ItKind; number: number; date: string; annex: string; folder: string; part: string }
/** Atti nella collezione "Codici": cartella del file e allegato (tipoNir) che contiene gli articoli. */
export const CODE_DEFS: CodeDef[] = [
  { key: "preleggi", name: "Disposizioni sulla legge in generale", short: "disp. prel. c.c.", kind: "REGIO DECRETO", number: 262, date: "1942-03-16", annex: "1", folder: "REGIO DECRETO_19420316_262/", part: "1" },
  { key: "cc", name: "Codice civile", short: "c.c.", kind: "REGIO DECRETO", number: 262, date: "1942-03-16", annex: "2", folder: "REGIO DECRETO_19420316_262/", part: "2" },
  { key: "cpc", name: "Codice di procedura civile", short: "c.p.c.", kind: "REGIO DECRETO", number: 1443, date: "1940-10-28", annex: "1", folder: "REGIO DECRETO_19401028_1443/", part: "1" },
];
export const CODE_LABELS: Record<CodeKey, { name: string; short: string }> = {
  cost: { name: "Costituzione", short: "Cost." },
  ...Object.fromEntries(CODE_DEFS.map((d) => [d.key, { name: d.name, short: d.short }])) as Record<Exclude<CodeKey, "cost">, { name: string; short: string }>,
};

const COST_URN = "urn:nir:stato:costituzione:1947-12-27";
const N2LS = "https://www.normattiva.it/uri-res/N2Ls?";

/** "art. 42 bis" -> "42bis" (come nei riferimenti scritti nelle domande). */
export const articleKey = (s: string) => s.toLowerCase().replace(/^.*art\.?\s*/, "").replace(/[\s.-]/g, "");
/** "42bis" -> "42-bis" per le etichette. */
export const articleLabel = (a: string) => a.replace(/^(\d+)([a-z]+)$/, "$1-$2");

/** Testo dell'articolo senza intestazione ("Art. N." e rubrica), senza i segni (( )) delle modifiche
 *  e senza le note redazionali in coda ("AGGIORNAMENTO (n)", dopo una riga di trattini). */
export function cleanArticle(raw: string): string {
  let lines = raw.replace(/\(\(|\)\)/g, "").split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim());
  const notes = lines.findIndex((l) => /^-{5,}$/.test(l));
  if (notes >= 0) lines = lines.slice(0, notes);
  const head = lines.findIndex((l) => /^Art\.\s*\d+/i.test(l));
  if (head >= 0 && head < 4) {
    lines = lines.slice(head + 1);
    const first = lines.findIndex(Boolean);
    if (first >= 0 && /^\(.*\)\.?$/.test(lines[first])) lines.splice(first, 1);
  }
  return lines.filter(Boolean).join("\n");
}
const isRepealed = (text: string) => /^(articolo\s+)?abrogat[oa]\b/i.test(text.trim());

interface Node { numNir?: string | null; rubricaNir?: string | null; testo?: string | null; tipoNir?: string | null; elementi?: Node[] | null }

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

/** Articoli di un codice dal file JSON della collezione "Codici". Gli articoli abrogati si scartano. */
export function parseCodeJson(json: unknown, def: CodeDef, vigenza: string | null): LawArticle[] {
  const out: LawArticle[] = [];
  let levels: string[] = [];
  const walk = (n: Node) => {
    for (const e of n.elementi ?? []) {
      if (e.testo) {
        if (e.tipoNir === def.part && e.numNir?.includes("-art.")) {
          const article = articleKey(e.numNir.split("-art.")[1]);
          const heading = e.rubricaNir?.replace(/^\(|\)\.?$|\.$/g, "").trim() || null;
          let text = cleanArticle(e.testo);
          // a volte la rubrica è scritta senza parentesi come prima riga del testo
          if (heading && text.split("\n")[0].replace(/\.$/, "").trim() === heading) text = text.split("\n").slice(1).join("\n");
          if (article && text && !isRepealed(text)) {
            const urn = urnNir(def.kind, def.date, def.number, article, def.annex);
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
  const doc = json as { annessi?: Node };
  if (doc.annessi) walk(doc.annessi);
  return out;
}

const UA = "Macalegge/0.1 (uso interno di uno studio legale)";
const API = "https://api.normattiva.it/t/normattiva.api/bff-opendata/v1/api/v1";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Codice civile, preleggi e codice di procedura civile, testo vigente (collezione "Codici", ~9 MB compressa). */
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
    if (!name) throw new Error(`${def.name}: non presente nella collezione Codici`);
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
export async function importCostituzione(htmlToPlain: (h: string) => string, articles = 139): Promise<{ rows: LawArticle[]; missing: number[] }> {
  const out: LawArticle[] = [];
  const missing: number[] = [];
  for (let n = 1; n <= articles; n++) {
    const urn = `${COST_URN}~art${n}`;
    let a: { articoloHtml?: string; articoloDataInizioVigenza?: string } | undefined;
    try {
      const r = await postWithRetry(`${API}/atto/dettaglio-atto-urn`, { urn });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      a = ((await r.json()) as { data?: { atto?: typeof a } }).data?.atto;
    } catch { missing.push(n); continue; }
    const text = cleanArticle(htmlToPlain(a?.articoloHtml ?? ""));
    const v = a?.articoloDataInizioVigenza;
    if (text && !isRepealed(text)) out.push({ id: `cost:${n}`, code: "cost", article: String(n), heading: null, path: null, text,
      url: N2LS + urn, nir_id: `it:${urn}`, vigenza: v && /^\d{8}$/.test(v) ? `in vigore dal ${v.slice(6, 8)}/${v.slice(4, 6)}/${v.slice(0, 4)}` : null });
    await sleep(250);
  }
  // se mancano troppi articoli Normattiva non sta rispondendo: meglio tenere la Costituzione già in archivio
  if (missing.length > 10) throw new Error(`Costituzione: ${missing.length} articoli non raggiungibili su Normattiva, riprova più tardi`);
  return { rows: out, missing };
}
