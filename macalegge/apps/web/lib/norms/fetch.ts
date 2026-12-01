// Testi normativi dalle API aperte ufficiali, su richiesta e con cache di 30 giorni.
// Normattiva: API Open Data (CC BY 4.0 dal 2026). EUR-Lex: endpoint SPARQL di Cellar (riuso documentato).
import { openCaseLaw } from "../caselaw/db";
import { decodeEntities } from "../caselaw/sources";
import { eurlexUrl, normattivaUrn, urnNir, type EuRef, type ItRef, type NormRef } from "./refs";
import { articleLabel, CODE_LABELS, type CodeKey, type LawArticle } from "./codes";

const NORMATTIVA = "https://api.normattiva.it/t/normattiva.api/bff-opendata/v1/api/v1";
const SPARQL = "https://publications.europa.eu/webapi/rdf/sparql";
const UA = "Macalegge/0.1 (uso interno di uno studio legale)";
const TTL_MS = 30 * 24 * 3600 * 1000;

export interface NormHit {
  id: string;
  title: string;           // "art. 27 l. 392/1978 (Durata della locazione)" o titolo dell'atto UE
  url: string;
  passage: string;
  vigenza: string | null;  // "in vigore dal 21/06/2011"
  full_text_read: boolean; // true se il passaggio è il testo dell'articolo
}

// Testi già letti: nel file locale se si può scrivere, altrimenti in memoria (es. server senza disco).
const memory = new Map<string, { json: string; fetched_at: string }>();
function cacheDb() {
  try { return openCaseLaw(); } catch { return null; }
}
async function cached<T>(key: string, fn: () => Promise<T | null>): Promise<T | null> {
  const db = cacheDb();
  const row = db
    ? db.prepare("select json, fetched_at from norms_cache where key = ?").get(key) as { json: string; fetched_at: string } | undefined
    : memory.get(key);
  if (row && Date.now() - Date.parse(row.fetched_at) < TTL_MS) return JSON.parse(row.json) as T;
  const v = await fn();
  if (v !== null) {
    const entry = { json: JSON.stringify(v), fetched_at: new Date().toISOString() };
    if (db) db.prepare("insert or replace into norms_cache values (?, ?, ?)").run(key, entry.json, entry.fetched_at);
    else { if (memory.size > 500) memory.clear(); memory.set(key, entry); }
  }
  return v;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, {
    method: "POST", headers: { "content-type": "application/json", "user-agent": UA },
    body: JSON.stringify(body), signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw new Error(`Normattiva: HTTP ${r.status}`);
  return (await r.json()) as T;
}

/** HTML dell'articolo -> testo leggibile. */
export function htmlToPlain(html: string): string {
  return html
    .replace(/<(br|\/p|\/div|\/li)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, (m) => decodeEntities(m))
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}

const vig = (d?: string | null) => (d && /^\d{8}$/.test(d) ? `in vigore dal ${d.slice(6, 8)}/${d.slice(4, 6)}/${d.slice(0, 4)}` : null);

interface AttoLista { listaAtti?: { dataGU: string; codiceRedazionale: string; titoloAtto?: string; descrizioneAtto: string; dataEmanazione?: string; numeroProvvedimento?: string; annoProvvedimento?: string }[] }
interface Dettaglio { data?: { atto?: { titolo?: string; sottoTitolo?: string; articoloHtml?: string; articoloDataInizioVigenza?: string } } }

export async function normattiva(ref: ItRef): Promise<NormHit | null> {
  return cached(`it:${ref.kind}:${ref.number}:${ref.year}:${ref.article ?? ""}`, async () => {
    // data di emanazione: nota per i codici, altrimenti dalla ricerca avanzata
    let date = ref.date ?? null;
    let actTitle = "";
    let actName = ref.label;
    if (!date) {
      const found = await postJson<AttoLista>(`${NORMATTIVA}/ricerca/avanzata`, {
        denominazioneAtto: ref.kind, numeroProvvedimento: ref.number, annoProvvedimento: ref.year,
        paginazione: { paginaCorrente: 1, numeroElementiPerPagina: 5 },
      });
      const atto = found.listaAtti?.find((x) => Number(x.numeroProvvedimento ?? NaN) === ref.number || x.descrizioneAtto.includes(`n. ${ref.number}`));
      if (!atto) return null;
      date = (atto.dataEmanazione ?? "").slice(0, 10) || null;
      if (!date) return null;
      actName = atto.descrizioneAtto;
      actTitle = decodeEntities((atto.titoloAtto ?? "").replace(/^\[|\]$/g, "").replace(/\s*\(\w+\)\s*$/, "")).replace(/\s+/g, " ").trim();
    }
    const url = normattivaUrn(ref.kind, date, ref.number, ref.article, ref.annex);
    if (!ref.article) {
      return { id: `it:${urnNir(ref.kind, date, ref.number, null, ref.annex)}`, title: `${actName}${actTitle ? ` (${actTitle})` : ""}`,
        url, passage: actTitle || actName, vigenza: null, full_text_read: false };
    }
    let det: Dettaglio;
    try {
      det = await postJson<Dettaglio>(`${NORMATTIVA}/atto/dettaglio-atto-urn`, { urn: urnNir(ref.kind, date, ref.number, ref.article, ref.annex) });
    } catch {
      // articolo non trovato (numerazione diversa, "bis"...): resta il link all'articolo
      return { id: `it:${urnNir(ref.kind, date, ref.number, ref.article, ref.annex)}`, title: ref.label, url,
        passage: "Testo dell'articolo non disponibile dalle API: apri il link ufficiale.", vigenza: null, full_text_read: false };
    }
    const a = det.data?.atto;
    const text = a?.articoloHtml ? htmlToPlain(a.articoloHtml) : "";
    if (!text) return null;
    const heading = text.match(/^Art\.\s*\d+[a-z-]*\.?\s*\(([^)]+)\)/i)?.[1];
    return {
      id: `it:${urnNir(ref.kind, date, ref.number, ref.article, ref.annex)}`, title: `${ref.label}${heading ? ` (${heading})` : ""}`, url,
      passage: text.replace(/^Art\.\s*\d+[a-z-]*\.?\s*(\([^)]+\)\.?)?\s*/i, "").replace(/\s+/g, " ").trim(),
      vigenza: vig(a?.articoloDataInizioVigenza), full_text_read: true,
    };
  });
}

async function sparql(query: string): Promise<{ results: { bindings: Record<string, { value: string }>[] } }> {
  const url = `${SPARQL}?query=${encodeURIComponent(query)}`;
  const r = await fetch(url, { headers: { accept: "application/sparql-results+json", "user-agent": UA }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`EUR-Lex: HTTP ${r.status}`);
  return r.json();
}

const ITA = "<http://publications.europa.eu/resource/authority/language/ITA>";

export async function eurlex(ref: EuRef): Promise<NormHit | null> {
  if (!/^3\d{4}[RLD]\d{4}$/.test(ref.celex)) return null;
  return cached(`eu:${ref.celex}:${ref.article ?? ""}`, async () => {
    const d = await sparql(`PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
      SELECT ?title WHERE { ?w cdm:resource_legal_id_celex "${ref.celex}"^^<http://www.w3.org/2001/XMLSchema#string> .
        ?e cdm:expression_belongs_to_work ?w ; cdm:expression_uses_language ${ITA} ; cdm:expression_title ?title } LIMIT 1`);
    const title = d.results.bindings[0]?.title.value;
    if (!title) return null;
    return { id: `eu:${ref.celex}${ref.article ? `:${ref.article}` : ""}`, title: `${ref.article ? `art. ${ref.article} — ` : ""}${title.split(/\s*\(Testo rilevante/)[0]}`,
      url: eurlexUrl(ref.celex), passage: title.replace(/\s+/g, " "), vigenza: null, full_text_read: false };
  });
}

const STOP = new Set(["della", "delle", "degli", "nella", "nelle", "sulla", "sulle", "quale", "quali", "come", "dove", "quando", "perché", "questo", "questa"]);

/** Atti UE il cui titolo italiano contiene le parole principali della domanda (indice full-text di Cellar). */
export async function eurlexSearch(question: string, limit = 3): Promise<NormHit[]> {
  const words = [...new Set(question.toLowerCase().normalize("NFC").match(/[a-zàèéìòù]{6,}/g) ?? [])].filter((w) => !STOP.has(w)).slice(0, 3);
  if (words.length < 2) return [];
  for (const n of [3, 2]) {
    if (words.length < n) continue;
    const hits = await titleSearch(words.slice(0, n), limit);
    if (hits.length) return hits;
  }
  return [];
}

async function titleSearch(words: string[], limit: number): Promise<NormHit[]> {
  const contains = words.map((w) => `"${w.replace(/"/g, "")}"`).join(" AND ");
  const res = await cached<NormHit[]>(`eus:${words.join(",")}`, async () => {
    const d = await sparql(`PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
      SELECT DISTINCT ?celex ?title WHERE { ?e cdm:expression_title ?title ; cdm:expression_uses_language ${ITA} ; cdm:expression_belongs_to_work ?w .
        ?w cdm:resource_legal_id_celex ?celex . ?title bif:contains '${contains}' . FILTER(REGEX(STR(?celex), "^3[0-9]{4}[RL]")) } LIMIT ${limit}`);
    return d.results.bindings.map((b) => ({ id: `eu:${b.celex.value}`, title: b.title.value.split(/\s*\(Testo rilevante/)[0], url: eurlexUrl(b.celex.value),
      passage: b.title.value.replace(/\s+/g, " "), vigenza: null, full_text_read: false }));
  });
  return res ?? [];
}

/** Articolo dell'archivio dei codici come fonte citabile. */
export function articleHit(a: LawArticle): NormHit {
  return { id: a.nir_id, title: `art. ${articleLabel(a.article)} ${CODE_LABELS[a.code].short}${a.heading ? ` (${a.heading})` : ""}`,
    url: a.url, passage: a.text.replace(/\s+/g, " ").trim(), vigenza: a.vigenza, full_text_read: true };
}

// Come si scrive ciascun codice dopo "art. N": "c.p." non deve prendere "c.p.c.", "c.p.p." o "c.p.a.".
const CODE_RE: [CodeKey, string][] = [
  ["cost", "Cost(?:ituzione|\\.|\\b)"],
  ["preleggi", "(?:disp(?:osizioni)?\\.?\\s*prel(?:iminari|\\.)?|preleggi)"],
  ["cpc", "c\\.\\s?p\\.\\s?c\\.|cod(?:ice)?\\.?\\s+(?:di\\s+)?proc(?:edura|\\.)?\\s+civ(?:ile|\\.)?"],
  ["cpp", "c\\.\\s?p\\.\\s?p\\.|cod(?:ice)?\\.?\\s+(?:di\\s+)?proc(?:edura|\\.)?\\s+pen(?:ale|\\.)?"],
  ["cpa", "c\\.\\s?p\\.\\s?a\\.|cod(?:ice)?\\.?\\s+(?:del\\s+)?proc(?:esso|\\.)?\\s+amm(?:inistrativo|\\.)?"],
  ["cp", "c\\.\\s?p\\.(?!\\s?[cpa]\\.)|cod(?:ice)?\\.?\\s+pen(?:ale|\\.)?"],
  ["cc", "c\\.\\s?c\\.|cod(?:ice)?\\.?\\s+civ(?:ile|\\.)?"],
  ["contratti", "d\\.?\\s?lgs\\.?\\s*(?:n\\.\\s*)?36\\s*(?:\\/|del\\s+)\\s*2023|cod(?:ice)?\\.?\\s+(?:dei\\s+)?contratti(?:\\s+pubblici)?"],
  ["consumo", "cod(?:ice)?\\.?\\s+(?:del\\s+)?cons(?:umo|\\.)"],
  ["privacy", "d\\.?\\s?lgs\\.?\\s*(?:n\\.\\s*)?196\\s*(?:\\/|del\\s+)\\s*2003|cod(?:ice)?\\.?\\s+(?:della\\s+)?privacy"],
  ["gdpr", "GDPR|reg(?:olamento|\\.)?\\s*\\(?UE\\)?\\s*(?:n\\.\\s*)?2016\\/679"],
];
const ART_NUM = "art(?:icol[oi]|t)?\\.?\\s*(\\d+(?:[-\\s]?(?:bis|ter|quater|quinquies|sexies|septies|octies|novies|decies))?)\\s*,?\\s*"
  + "(?:(?:comma|par(?:agrafo|\\.)?)\\s*\\d+\\s*,?\\s*)?(?:(?:del|della|dello|dal|dalla|dei|delle)\\s+)?";

/** "art. 41 Cost.", "art. 640 c.p.", "articolo 6 del GDPR", "art. 33 cod. consumo" -> ["cost:41", "cp:640", …] */
export function codeRefs(text: string): string[] {
  const out = new Set<string>();
  for (const [key, re] of CODE_RE) {
    const r = new RegExp(`${ART_NUM}(?:${re})`, "gi");
    for (let m = r.exec(text); m; m = r.exec(text)) out.add(`${key}:${m[1].toLowerCase().replace(/[-\s]/g, "")}`);
  }
  return [...out];
}

/** Norme per una domanda, in quest'ordine: articoli dei codici citati e presenti nell'archivio (testo completo, senza rete),
 *  altri riferimenti scritti (Normattiva, EUR-Lex), articoli dei codici più pertinenti per argomento;
 *  atti UE per parole del titolo solo se non c'è nessun riferimento. */
export async function findNorms(question: string, refs: NormRef[]): Promise<{ hits: NormHit[]; errors: string[] }> {
  const errors: string[] = [];
  const hits: NormHit[] = [];
  const add = (h: NormHit) => { if (!hits.some((x) => x.id === h.id)) hits.push(h); };
  const store = await import("../caselaw/store").catch(() => null);
  const cited = codeRefs(question);
  try {
    if (store && cited.length) {
      const found = await store.getArticles(cited);
      for (const id of cited) { const a = found.find((x) => x.id === id); if (a) add(articleHit(a)); }
    }
  } catch (e) { console.error("archivio dei codici non disponibile:", e instanceof Error ? e.message : e); }
  for (const r of refs.slice(0, 4)) {
    // già preso dall'archivio con il testo completo: non serve chiederlo di nuovo
    const id = r.system === "it" ? (r.date ? `it:${urnNir(r.kind, r.date, r.number, r.article, r.annex)}` : null) : `eu:${r.celex}${r.article ? `:${r.article}` : ""}`;
    const known = !!id && hits.some((h) => h.id === id);
    if (known) continue;
    try {
      const h = r.system === "it" ? await normattiva(r) : await eurlex(r);
      if (h) add(h); else errors.push(`${r.label}: non trovato`);
    } catch (e) {
      errors.push(`${r.label}: ${e instanceof Error ? e.message : "errore"}`);
    }
  }
  try {
    if (store) for (const a of await store.searchArticles(question, refs.length || cited.length ? 2 : 3)) add(articleHit(a));
  } catch (e) { console.error("archivio dei codici non disponibile:", e instanceof Error ? e.message : e); }
  if (!refs.length) {
    try { for (const h of await eurlexSearch(question)) add(h); } catch (e) { errors.push(`EUR-Lex: ${e instanceof Error ? e.message : "errore"}`); }
  }
  return { hits, errors };
}
